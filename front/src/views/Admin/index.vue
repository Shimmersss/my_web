<template>
  <div class="admin-page">
    <div class="admin-shell">
      <header class="admin-header">
        <div>
          <h1>小站管理</h1>
          <p v-if="auth.isRoot" class="admin-live" :class="{ ready: loadedAt && !readFailed, failed: readFailed }" role="status">
            <i aria-hidden="true"></i>
            {{ loading ? '正在读取账号数据…' : readFailed ? '读取失败' : '账号数据已更新' }}
            <time v-if="loadedAt">{{ readFailed ? '上次更新 ' : '' }}{{ loadedAt }}</time>
          </p>
        </div>
        <button v-if="auth.isRoot" class="ghost" :disabled="loading" @click="loadDashboard()">
          <n-icon size="17" :class="{ refreshing: loading }"><RefreshOutline /></n-icon>{{ readFailed ? '重新读取' : '刷新账目' }}
        </button>
      </header>
      <n-alert v-if="!auth.isRoot" type="warning" title="需要 root 账户登录" />
      <n-alert v-if="errorMsg" type="error" :title="errorMsg" closable @close="errorMsg = ''" />
      <template v-if="auth.isRoot && loadedAt">
        <section id="overview" class="stat-grid" aria-label="累计数据">
          <button v-for="item in statCards" :key="item.label" type="button" class="stat-card" @click="openStat(item)">
            <span>{{ item.label }}<n-icon size="21"><component :is="item.icon" /></n-icon></span>
            <strong>{{ item.value }}</strong>
            <small>{{ item.hint }}</small>
          </button>
        </section>
        <div class="admin-workspace">
          <AdminDirectory :active="panel" @pick="pickPanel" />
          <div ref="content" class="admin-content" role="region" aria-label="当前管理分区" tabindex="-1">
            <AccountLedger ref="ledger" :panel="panel" :users="users" :transactions="transactions"
              @reload="loadDashboard()" @reset="openPasswordReset" @history="pickPanel('transactions-panel')" />
        <section v-show="panel === 'access-panel'" id="access-panel" class="admin-panel" :inert="savingPanel === 'access-panel'" :aria-busy="savingPanel === 'access-panel'">
          <div class="panel-title">
            <div>
              <h2>栏目可见范围</h2>
            </div>
            <button class="primary" :disabled="!!savingPanel" @click="savePanel(saveVisibility)">
              保存可见范围
            </button>
          </div>
          <p class="panel-desc">
            修改后点击保存才会对新访问生效；进入后台仅加载当前配置。
          </p>
          <div class="visibility-grid">
            <label v-for="item in visibilityItems" :key="item.key"
              >{{ item.label
              }}<select v-model="visibilityForm[item.key]">
                <option v-if="item.key !== 'ImageGenerate'" value="PUBLIC">
                  所有人（含访客）
                </option>
                <option value="USER">登录用户</option>
                <option value="ROOT">仅 root</option>
              </select></label
            >
          </div>
        </section>
        <section v-show="panel === 'announcement-panel'" id="announcement-panel" class="admin-panel" :inert="savingPanel === 'announcement-panel'" :aria-busy="savingPanel === 'announcement-panel'">
          <div class="panel-title">
            <div>
              <h2>站点公告</h2>
            </div>
            <button class="primary" :disabled="!!savingPanel" @click="savePanel(saveAnnouncement)">
              {{ savingPanel === 'announcement-panel' ? "保存中…" : "保存公告" }}
            </button>
          </div>
          <p class="panel-desc">
            开启后在全站顶部横幅显示，访客与登录用户均可见；仅支持纯文本单行内容。暂停的模块只隐藏入口，不再自动显示暂停提示。
          </p>
          <div class="announcement-form">
            <label class="feature-switch"><input v-model="announcementForm.enabled" type="checkbox" /> 显示公告</label>
            <label>标题<n-input v-model:value="announcementForm.title" maxlength="20" show-count placeholder="公告" /></label>
            <label>内容<n-input v-model:value="announcementForm.content" type="textarea" maxlength="200" show-count :autosize="{ minRows: 2, maxRows: 4 }" placeholder="例如：今晚 22:00–23:00 维护，期间论文翻译暂停提交。" /></label>
            <label>样式<select v-model="announcementForm.tone">
                <option value="info">普通（中性底色）</option>
                <option value="warning">提醒（强调色）</option>
              </select></label>
          </div>
        </section>
        <section v-show="panel === 'community-panel'" id="community-panel" class="admin-panel">
          <div class="panel-title">
            <div>
              <h2>留言管理</h2>
            </div>
            <select v-model="guestbookType" aria-label="留言类型" @change="loadGuestbook(1)">
              <option value="all">全部内容</option>
              <option value="message">主留言</option>
              <option value="reply">回复</option>
            </select>
          </div>
          <p class="panel-desc">
            删除主留言会一并删除其回复、点赞和相关通知；点击“定位”可在公开留言板查看上下文。
          </p>
          <div
            class="table-wrap audit-table-wrap"
            tabindex="0"
            role="region"
            aria-label="留言管理，可上下滚动"
          >
            <table>
              <thead>
                <tr>
                  <th>类型</th>
                  <th>作者</th>
                  <th>内容</th>
                  <th>互动</th>
                  <th>时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="entry in guestbookEntries" :key="entry.id">
                  <td>{{ entry.parentId ? "回复" : "主留言" }}</td>
                  <td>{{ entry.username }}</td>
                  <td class="guestbook-content">{{ entry.content }}</td>
                  <td>
                    ♥ {{ entry.likeCount || 0 }} · ↳ {{ entry.replyCount || 0 }}
                  </td>
                  <td>{{ formatGuestbookDate(entry.createdAt) }}</td>
                  <td>
                    <button class="small" @click="openGuestbookEntry(entry)">
                      定位</button
                    ><button
                      class="small danger"
                      @click="deleteGuestbook(entry)"
                    >
                      删除
                    </button>
                  </td>
                </tr>
                <tr v-if="!guestbookEntries.length">
                  <td colspan="6" class="muted">暂无留言</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-if="guestbookTotalPages > 1" class="pagination-controls">
            <button
              class="small"
              :disabled="guestbookPage <= 1"
              @click="loadGuestbook(guestbookPage - 1)"
            >
              上一页</button
            ><span>{{ guestbookPage }} / {{ guestbookTotalPages }}</span
            ><button
              class="small"
              :disabled="guestbookPage >= guestbookTotalPages"
              @click="loadGuestbook(guestbookPage + 1)"
            >
              下一页
            </button>
          </div>
        </section>
        <section v-show="panel === 'providers-panel'" id="providers-panel" class="admin-panel" :inert="savingPanel === 'providers-panel'" :aria-busy="savingPanel === 'providers-panel'">
          <div class="panel-title">
            <div>
              <h2>API 与模型配置</h2>
            </div>
            <button class="primary" :disabled="!!savingPanel" @click="savePanel(saveApiSettings)">保存配置</button>
          </div>
          <p class="panel-desc">
            修改后立即对新任务生效。API Key
            只显示末四位，留空保留原密钥。可先测试当前表单配置，再决定是否保存。
          </p>
          <div class="provider-grid">
            <div
              v-for="provider in providerCards"
              :key="provider.key"
              class="provider-card"
            >
              <div class="provider-head">
                <div>
                  <h3>{{ provider.name }}</h3>
                  <span>{{ provider.description }}</span>
                </div>
                <n-tag
                  :type="
                    apiKeyHints[provider.key] !== '未配置'
                      ? 'success'
                      : 'warning'
                  "
                  size="small"
                  :bordered="false"
                  >{{ apiKeyHints[provider.key] }}</n-tag
                >
              </div>
              <n-input
                v-model:value="apiForm[provider.key].baseUrl" :input-props="{ 'aria-label': provider.name + ' 地址', autocomplete: 'off' }"
                placeholder="Base URL"
              /><label
                v-if="provider.key === 'llm'"
                class="provider-protocol field-gap"
                >接口协议<select v-model="apiForm.llm.protocol">
                  <option value="auto">自动识别（推荐）</option>
                  <option value="openai">OpenAI Chat Completions</option>
                  <option value="claude">Claude Messages</option></select
                ><span
                  >OpenAI 使用 `/v1/chat/completions`；Claude 使用
                  `/v1/messages`。</span
                ></label
              ><n-input
                v-if="provider.key === 'llm' || provider.key === 'babeldoc'"
                v-model:value="apiForm[provider.key].model" :input-props="{ 'aria-label': provider.name + ' 模型名称', autocomplete: 'off' }"
                class="field-gap"
                placeholder="模型名称"
              /><n-input
                v-if="provider.key === 'zotero'"
                v-model:value="apiForm.zotero.userId" :input-props="{ 'aria-label': 'Zotero 用户 ID', autocomplete: 'off' }"
                class="field-gap"
                placeholder="Zotero User ID"
              /><n-input-number
                v-if="provider.key === 'research'" :min="1" :max="12" :precision="0"
                v-model:value="apiForm.research.maxSearches" :input-props="{ 'aria-label': '单任务最大检索次数', autocomplete: 'off' }"
                class="field-gap"
                placeholder="单任务最大检索次数"
              /><n-input
                v-model:value="apiForm[provider.key].apiKey" :input-props="{ 'aria-label': provider.name + ' 密钥', autocomplete: 'off' }"
                class="field-gap"
                type="password"
                show-password-on="click"
                :placeholder="
                  apiKeyHints[provider.key] === '未配置'
                    ? '输入 Key'
                    : '留空保留当前 Key'
                "
              />
              <div class="provider-actions">
                <button
                  class="small"
                  :disabled="!!testingProvider"
                  @click="testApiConnection(provider.key)"
                >
                  {{
                    testingProvider === provider.key ? "测试中…" : "测试连通性"
                  }}</button
                ><span
                  v-if="testResults[provider.key]"
                  class="test-result"
                  :class="testResults[provider.key].type"
                  >{{ testResults[provider.key].text
                  }}<em v-if="testResults[provider.key].latencyMs">
                    · {{ testResults[provider.key].latencyMs }} ms</em
                  ></span
                >
              </div>
            </div>
          </div>
        </section>
        <section v-show="panel === 'presentation-panel'" id="presentation-panel" class="admin-panel" :inert="savingPanel === 'presentation-panel'" :aria-busy="savingPanel === 'presentation-panel'">
          <div class="panel-title">
            <div>
              <h2>Codex 演示生成</h2>
            </div>
            <button class="primary" :disabled="!!savingPanel" @click="savePanel(saveCodexPptSettings)">
              保存 Codex 配置
            </button>
          </div>
          <p class="panel-desc">
            PPTX 与 HTML 统一使用锁定的 Codex CLI 0.147.0。PPTX 按 Skill 生成
            PPTD；HTML 只生成受限 JSON 计划，再由固定 reveal.js
            渲染器输出。未填写 Key 时会自动复用本机已登录 Codex CLI 的 CCSwitch
            活跃 Provider（仅认证与模型中转配置，绝不加载本机
            MCP、规则或插件）。
          </p>
          <div class="provider-card">
            <div class="provider-head">
              <div>
                <h3>OpenAI Codex CLI</h3>
                <span
                  >临时 CODEX_HOME · workspace-write sandbox · PPTD / HTML
                  JSON</span
                >
              </div>
              <n-tag
                :type="codexPptApiHint !== '未配置' ? 'success' : 'warning'"
                size="small"
                :bordered="false"
                >{{ codexPptApiHint }}</n-tag
              >
            </div>
            <div class="form-grid">
              <label
                >模型<select v-model="codexPptForm.model">
                  <option value="gpt-5.6-terra">gpt-5.6-terra（默认）</option>
                  <option value="gpt-5.6-sol">gpt-5.6-sol</option>
                  <option value="gpt-5.6-luna">gpt-5.6-luna</option>
                  <option value="gpt-5.4">gpt-5.4（CCSwitch）</option>
                </select></label
              ><label
                >Reasoning effort<select v-model="codexPptForm.reasoningEffort">
                  <option
                    v-for="effort in [
                      'low',
                      'medium',
                      'high',
                      'xhigh',
                      'max',
                      'ultra',
                    ]"
                    :key="effort"
                    :value="effort"
                  >
                    {{ effort }}
                  </option>
                </select></label
              >
            </div>
            <n-input
              v-model:value="codexPptForm.providerBaseUrl" :input-props="{ 'aria-label': '演示生成服务地址', autocomplete: 'off' }"
              class="field-gap"
              placeholder="CCSwitch Responses Base URL（例如 https://relay.example.com；留空走默认 OpenAI）"
            /><n-input
              v-model:value="codexPptForm.apiKey" :input-props="{ 'aria-label': '演示生成密钥', autocomplete: 'off' }"
              type="password"
              show-password-on="click"
              :placeholder="
                codexPptLocalCli
                  ? '本机 Codex CLI 已登录；可留空'
                  : codexPptApiHint === '未配置'
                    ? '输入 OpenAI API Key'
                    : '留空保留当前 Key'
              "
            /><small class="field-help"
              >填写 Base URL 后，服务端临时配置会固定为
              <code>OpenAI / responses / requires_openai_auth=true</code
              >，并采用所选模型、审核模型、response storage/network、1M 上下文与
              900k compact 限制；不会加载本机 MCP、规则或插件。</small
            >
            <div class="provider-actions">
              <button
                class="small"
                :disabled="!!testingProvider"
                @click="testCodexPptConnection"
              >
                {{
                  testingProvider === "codexPpt"
                    ? "测试中…"
                    : "测试 Codex CLI 延迟"
                }}</button
              ><span
                v-if="testResults.codexPpt"
                class="test-result"
                :class="testResults.codexPpt.type"
                >{{ testResults.codexPpt.text
                }}<em v-if="testResults.codexPpt.latencyMs">
                  · {{ testResults.codexPpt.latencyMs }} ms</em
                ></span
              >
            </div>
          </div>
        </section>
        <section v-show="panel === 'image-panel'" id="image-panel" class="admin-panel" :inert="savingPanel === 'image-panel'" :aria-busy="savingPanel === 'image-panel'">
          <div class="panel-title">
            <div>
              <h2>GPT Image 2 生图</h2>
            </div>
            <button class="primary" :disabled="!!savingPanel" @click="savePanel(saveImageGenerationSettings)">
              保存生图配置
            </button>
          </div>
          <p class="panel-desc">
            PPT 视觉素材与独立“GPT
            生图”工作台共享这套服务端配置。密钥不会下发浏览器，也不会读取或转发
            Codex CLI 登录态。
          </p>
          <div class="provider-card">
            <div class="provider-head">
              <div>
                <h3>OpenAI Images API</h3>
                <span>generations + edits · 仅接收 PNG base64 响应</span>
              </div>
              <n-tag
                :type="
                  imageGenerationApiHint !== '未配置' ? 'success' : 'warning'
                "
                size="small"
                :bordered="false"
                >{{ imageGenerationApiHint }}</n-tag
              >
            </div>
            <n-input
              v-model:value="imageGenerationForm.baseUrl" :input-props="{ 'aria-label': '图片服务地址', autocomplete: 'off' }"
              placeholder="https://api.openai.com/v1 或完整 /images/generations 地址"
            />
            <div class="form-grid">
              <label
                >模型<n-input
                  v-model:value="imageGenerationForm.model"
                  placeholder="gpt-image-2" /></label
              ><label
                >PPT 默认质量<select v-model="imageGenerationForm.quality">
                  <option value="low">low</option>
                  <option value="medium">medium（默认）</option>
                  <option value="high">high</option>
                </select></label
              ><label
                >PPT 每任务最多图片<n-input-number
                  v-model:value="imageGenerationForm.maxImages"
                  :min="1"
                  :max="10"
              /></label>
            </div>
            <n-input
              v-model:value="imageGenerationForm.apiKey" :input-props="{ 'aria-label': '图片服务密钥', autocomplete: 'off' }"
              type="password"
              show-password-on="click"
              :placeholder="
                imageGenerationApiHint === '未配置'
                  ? '输入 Images API Key'
                  : '留空保留当前 Key'
              "
            /><small class="field-help"
              >可填写 Base URL 或完整 generations 地址，系统会自动推导 edits
              地址。实际任务只接受 <code>data[0].b64_json</code>。</small
            >
            <div class="provider-actions">
              <button
                class="small"
                :disabled="!!testingProvider"
                @click="testImageGenerationConnection"
              >
                {{
                  testingProvider === "imageGeneration"
                    ? "测试中…"
                    : "测试 Images API 延迟"
                }}</button
              ><span
                v-if="testResults.imageGeneration"
                class="test-result"
                :class="testResults.imageGeneration.type"
                >{{ testResults.imageGeneration.text
                }}<em v-if="testResults.imageGeneration.latencyMs">
                  · {{ testResults.imageGeneration.latencyMs }} ms</em
                ></span
              >
            </div>
          </div>
        </section>
        <section v-show="panel === 'storage-panel'" id="storage-panel" class="admin-panel" :inert="savingPanel === 'storage-panel'" :aria-busy="savingPanel === 'storage-panel'">
          <div class="panel-title">
            <div>
              <h2>任务文件保留</h2>
            </div>
            <button class="primary" :disabled="!!savingPanel || !changedRetention.length" @click="savePanel(saveRetention)">
              保存保留配置
            </button>
          </div>
          <p class="panel-desc">
            每类任务单独设置用户和全站上限。保存时只更新有改动的类别，超出上限的历史文件可能被永久删除。占卜报告最长保留 30 天。
          </p>
          <div class="retention-grid">
            <div v-for="item in retention" :key="item.key">
              <h3>{{ item.title }}</h3>
              <template v-if="item.saved">
                <label>每用户最多保留（{{ item.unit }}）
                  <n-input-number v-model:value="item.maxPerUser" :min="1" :max="100" :precision="0" :clearable="false" />
                </label>
                <label>全站最多保留（{{ item.unit }}）
                  <n-input-number v-model:value="item.maxTotal" :min="1" :max="1000" :precision="0" :clearable="false" />
                </label>
              </template>
              <p v-else class="muted">未读到此项设置</p>
            </div>
          </div>
        </section>
        <section v-show="panel === 'ranking-panel'" id="ranking-panel" class="admin-panel" :inert="savingPanel === 'ranking-panel'" :aria-busy="savingPanel === 'ranking-panel'">
          <div class="panel-title">
            <div>
              <h2>全站周榜/月榜任务</h2>
            </div>
            <div class="panel-actions">
              <button
                class="small"
                :disabled="rankingRefreshLoading"
                @click="refreshGithubRanking"
              >
                {{ rankingRefreshLoading ? "提交中…" : "手动刷新榜单" }}</button
              ><button class="primary" :disabled="!!savingPanel" @click="savePanel(saveGithubRankingSettings)">
                保存榜单配置
              </button>
            </div>
          </div>
          <p class="panel-desc">
            默认每 24 小时抓取一次全 GitHub
            新建公开仓库榜单；后台任务每小时检查一次，但不会突破这里设置的间隔。手动刷新会在后台执行，并受冷却时间限制。
          </p>
          <div class="form-grid">
            <label
              >自动抓取<select v-model="rankingForm.enabled">
                <option :value="true">启用</option>
                <option :value="false">停用</option>
              </select></label
            ><label
              >自动刷新间隔（小时）<n-input-number
                v-model:value="rankingForm.refreshIntervalHours"
                :min="6"
                :max="168" /></label
            ><label
              >手动刷新冷却（分钟）<n-input-number
                v-model:value="rankingForm.manualCooldownMinutes"
                :min="15"
                :max="1440" /></label
            ><label
              >周榜项目数<n-input-number
                v-model:value="rankingForm.weeklyLimit"
                :min="1"
                :max="20" /></label
            ><label
              >月榜项目数<n-input-number
                v-model:value="rankingForm.monthlyLimit"
                :min="1"
                :max="20" /></label
            ><label
              >AI 项目总结<select v-model="rankingForm.aiSummaryEnabled">
                <option :value="true">启用 Mimo 总结</option>
                <option :value="false">只显示 GitHub 描述</option>
              </select></label
            >
          </div>
        </section>
          <section v-show="panel === 'billing-panel'" id="billing-panel" class="admin-panel">
            <div class="panel-title">
              <div>
                <h2>计费与签到</h2>
              </div>
              <button class="primary" :disabled="savingQuota" @click="saveSettings">保存</button>
            </div>
            <div class="form-grid">
              <label
                >PDF 翻译 / 页<n-input-number
                  v-model:value="settings.translationCreditPerPage"
                  :min="1" /></label
              ><label
                >PPT 生成 / 次<n-input-number
                  v-model:value="settings.pptCreditPerTask"
                  :min="1" /></label
              ><label
                >月下抽卡 / 次<n-input-number
                  v-model:value="settings.moonlitCreditPerDraw"
                  :min="1" /></label
              ><label
                >生图 low / 张<n-input-number
                  v-model:value="settings.imageLowCredits"
                  :min="1" /></label
              ><label
                >生图 medium / 张<n-input-number
                  v-model:value="settings.imageMediumCredits"
                  :min="1" /></label
              ><label
                >生图 high / 张<n-input-number
                  v-model:value="settings.imageHighCredits"
                  :min="1" /></label
              ><label
                >每日签到<select v-model="settings.dailyCheckinEnabled">
                  <option :value="true">开启</option>
                  <option :value="false">关闭</option>
                </select></label
              ><label
                >签到最低积分<n-input-number
                  v-model:value="settings.dailyCheckinMinCredits"
                  :min="1"
                  :max="1000"
                  :disabled="!settings.dailyCheckinEnabled" /></label
              ><label
                >签到最高积分<n-input-number
                  v-model:value="settings.dailyCheckinMaxCredits"
                  :min="1"
                  :max="1000"
                  :disabled="!settings.dailyCheckinEnabled"
              /></label>
            </div>
          </section>
          <section v-show="panel === 'invite-create-panel'" id="invite-create-panel" class="admin-panel" :inert="savingPanel === 'invite-create-panel'" :aria-busy="savingPanel === 'invite-create-panel'">
            <div class="panel-title">
              <div>
                <h2>生成邀请码</h2>
              </div>
            </div>
            <div class="form-grid">
              <label
                >自定义邀请码<n-input
                  v-model:value="inviteForm.code"
                  placeholder="留空自动生成" /></label
              ><label
                >赠送积分<n-input-number
                  v-model:value="inviteForm.credits"
                  :min="0" /></label
              ><label
                >最大使用次数<n-input-number
                  v-model:value="inviteForm.maxUses"
                  :min="1" /></label
              ><label
                >过期时间（本地时间，可留空）<input
                  v-model="inviteForm.expiresAt" type="datetime-local" /></label>
            </div>
            <button class="primary wide" :disabled="!!savingPanel" @click="savePanel(createInvite)">
              生成并复制邀请码
            </button>
          </section>
        <section v-show="panel === 'invites-panel'" id="invites-panel" class="admin-panel">
          <div class="panel-title">
            <div>
              <h2>邀请码管理</h2>
            </div>
            <span class="muted"
              >{{ invites.length }} 条记录 · 可上下拖动查看</span
            >
          </div>
          <div
            class="table-wrap audit-table-wrap"
            tabindex="0"
            role="region"
            aria-label="邀请码管理，可上下滚动"
          >
            <table>
              <thead>
                <tr>
                  <th>邀请码</th>
                  <th>额度</th>
                  <th>使用情况</th>
                  <th>过期时间</th>
                  <th>状态</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="invite in invites" :key="invite.id">
                  <td>
                    <code>{{ invite.code }}</code>
                    <button class="small" @click="copyCode(invite.code)">复制</button>
                  </td>
                  <td>{{ invite.credits }}</td>
                  <td>{{ invite.used_count }} / {{ invite.max_uses }}</td>
                  <td>{{ invite.expires_at ? formatDate(invite.expires_at) : '不限' }}</td>
                  <td>{{ inviteStatus(invite) }}</td>
                  <td>
                    <button class="small" @click="toggleInvite(invite)">
                      {{ invite.enabled ? "撤销" : "恢复" }}</button
                    ><button
                      v-if="invite.used_count === 0"
                      class="small danger"
                      @click="deleteInvite(invite)"
                    >
                      删除
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
        <section v-show="panel === 'matchmaking-trial-panel'" id="matchmaking-trial-panel" class="admin-panel">
          <div class="panel-title">
            <div><h2>内测邀请码（已停止发放）</h2></div>
            <span class="muted">{{ trialCodes.length }} 枚 · root 可随时查看使用情况与完整码</span>
          </div>
          <p class="panel-desc">新邀请码已停止发放。已发出的邀请码在有效期内仍可兑换一次免费的 AI 深度解读，失败可重试；这里可以查看使用情况、复制或撤销。</p>
          <div class="table-wrap audit-table-wrap" tabindex="0" role="region" aria-label="内测邀请码管理，可上下滚动">
            <table>
              <thead><tr><th>邀请码</th><th>状态</th><th>首次截止</th><th>兑换时间</th><th>完成时间</th><th>报告</th><th>操作</th></tr></thead>
              <tbody>
                <tr v-for="code in trialCodes" :key="code.id">
                  <td class="trial-code-cell">
                    <code v-if="code.codeRecoverable">{{ code.code }}</code>
                    <span v-else class="muted">历史码不可恢复（****{{ code.codeSuffix }}）</span>
                    <button v-if="code.codeRecoverable" class="small" @click="copyCode(code.code)">复制</button>
                  </td>
                  <td>{{ trialCodeStatus(code) }}</td>
                  <td>{{ formatDate(code.expiresAt) }}</td>
                  <td>{{ formatDate(code.redeemedAt) }}</td>
                  <td>{{ formatDate(code.completedAt) }}</td>
                  <td><a v-if="code.reportId" :href="`/tarot-reading/report/${code.reportId}`">查看</a><span v-else>—</span></td>
                  <td><button class="small" @click="toggleTrialCode(code)">{{ code.enabled ? "撤销" : "恢复" }}</button></td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      <section v-show="panel === 'matchmaking-panel'" id="matchmaking-panel" class="admin-panel" :inert="savingPanel === 'matchmaking-panel'" :aria-busy="savingPanel === 'matchmaking-panel'"><div class="panel-title"><div><h2>月下占卜 / 文本模型</h2></div><button class="primary" :disabled="!!savingPanel" @click="savePanel(saveMatchmakingSettings)">保存占卜模型配置</button></div><p class="panel-desc">默认继承「LLM 通用模型」的配置。填写并保存后，只会覆盖月下占卜的 AI 深度解读；密钥不会返回浏览器。</p><div class="provider-card"><div class="provider-head"><div><h3>专属文本模型</h3><span>不联网检索，只依据服务器抽定的牌阵、牌义与用户问题撰写解读。</span></div><n-tag :type="matchmakingApiHint !== '未配置' ? 'success' : 'warning'" size="small" :bordered="false">{{ matchmakingApiHint }}</n-tag></div><label class="feature-switch"><input v-model="matchmakingForm.tarotAiEnabled" type="checkbox" /> 开放“AI 深度解读” <small>关闭后即时牌义、抽牌与已有报告不受影响</small></label><n-input v-model:value="matchmakingForm.baseUrl" :input-props="{ 'aria-label': '占卜模型地址', autocomplete: 'off' }" placeholder="Base URL" /><label class="provider-protocol field-gap">接口协议<select v-model="matchmakingForm.protocol"><option value="auto">自动识别（推荐）</option><option value="openai">OpenAI Chat Completions</option><option value="claude">Claude Messages</option></select></label><n-input v-model:value="matchmakingForm.model" :input-props="{ 'aria-label': '占卜模型名称', autocomplete: 'off' }" class="field-gap" placeholder="模型名称" /><n-input v-model:value="matchmakingForm.apiKey" :input-props="{ 'aria-label': '占卜模型密钥', autocomplete: 'off' }" class="field-gap" type="password" show-password-on="click" :placeholder="matchmakingApiHint === '未配置' ? '输入 Key' : '留空保留当前 Key'" /><div class="provider-actions"><button class="small" :disabled="!!testingProvider" @click="testMatchmakingConnection">{{ testingProvider === 'matchmaking' ? '测试中…' : '测试连通性' }}</button><span v-if="testResults.matchmaking" class="test-result" :class="testResults.matchmaking.type">{{ testResults.matchmaking.text }}<em v-if="testResults.matchmaking.latencyMs"> · {{ testResults.matchmaking.latencyMs }} ms</em></span></div></div></section>
      <section v-show="panel === 'matchmaking-billing-panel'" id="matchmaking-billing-panel" class="admin-panel"><div class="panel-title"><div><h2>AI 深度解读积分</h2></div><button class="primary" :disabled="savingQuota" @click="saveSettings">保存计费规则</button></div><p class="panel-desc">每次提交 AI 深度解读扣一次积分。任务失败后会尝试返还，实际到账以流水为准。抽牌与即时牌义不收费。</p><div class="form-grid"><label>AI 深度解读 / 份<n-input-number v-model:value="settings.matchmakingCreditPerReport" :min="1" /></label></div></section>
          </div>
        </div>
      </template>
      <n-modal v-model:show="passwordResetModalOpen" preset="dialog" style="width:min(440px,calc(100vw - 26px))" :title="`重置 ${passwordResetTarget?.username || ''} 的密码`" :mask-closable="!passwordResetSubmitting" :close-on-esc="!passwordResetSubmitting" :closable="!passwordResetSubmitting">
        <form class="password-reset-form" @submit.prevent="resetPassword">
          <p>新密码至少 10 位。保存后，该账户当前所有登录会话都会退出。</p>
          <n-input v-model:value="passwordResetForm.password" type="password" show-password-on="click" :disabled="passwordResetSubmitting" :input-props="{ autocomplete: 'new-password', 'aria-label': '新密码' }" placeholder="输入新密码" />
          <n-input v-model:value="passwordResetForm.confirmPassword" type="password" show-password-on="click" :disabled="passwordResetSubmitting" :input-props="{ autocomplete: 'new-password', 'aria-label': '确认新密码' }" placeholder="再次输入新密码" />
          <n-alert v-if="passwordResetError" type="error" :title="passwordResetError" />
          <div class="password-reset-actions"><button type="button" class="small" :disabled="passwordResetSubmitting" @click="passwordResetModalOpen = false">取消</button><button type="submit" class="primary" :disabled="passwordResetSubmitting">{{ passwordResetSubmitting ? "重置中…" : "确认重置" }}</button></div>
        </form>
      </n-modal>
    </div>
  </div>
</template>
<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { RefreshOutline, PeopleOutline, TicketOutline, WalletOutline, ReceiptOutline } from "@vicons/ionicons5";
import AdminDirectory from "./AdminDirectory.vue";
import AccountLedger from "./AccountLedger.vue";
import { adminSection } from "./sections";
import { requestChannel } from "@/utils/requestChannel";
import { useConfirmation } from "@/composables/useConfirmation";
import { NAlert, NIcon, NInput, NInputNumber, NModal, NTag, useMessage } from "naive-ui";
import {
  createInviteCode,
  deleteAdminGuestbookEntry,
  deleteInviteCode,
  getAdminAccounts,
  getAdminGuestbookEntries,
  requestGithubRankingRefresh,
  resetAdminUserPassword,
  testAdminApiSettings,
  updateAdminApiSettings,
  updateInviteStatus,
  updateMatchmakingTrialCode,
  updateQuotaSettings,
} from "@/api";
import { trialCodeStatus as resolveTrialCodeStatus } from "@/utils/matchmakingTrial";
import { useAuthStore } from "@/stores/auth";
const visibilityForm = reactive({
  Publications: "PUBLIC",
  Translate: "USER",
  Contact: "USER",
  ImageGenerate: "USER",
  Matchmaking: "USER",
  News: "PUBLIC",
  Guestbook: "PUBLIC",
});
const announcementForm = reactive({ enabled: false, title: "公告", content: "", tone: "info" });
const visibilityItems = [
  { key: "Publications", label: "文献库" },
  { key: "Translate", label: "论文翻译" },
  { key: "Contact", label: "PPT 生成" },
  { key: "ImageGenerate", label: "GPT 生图" },
  { key: "Matchmaking", label: "月下占卜" },
  { key: "News", label: "GitHub 项目" },
  { key: "Guestbook", label: "留言板" },
];
const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const content = ref(null);
const ledger = ref(null);
function openStat(item) {
  ledger.value?.openOverview(item.target, item.filter);
  pickPanel(item.target);
}
const panel = computed(() => adminSection(route.hash));
const confirmAction = useConfirmation();
const lifetime = new AbortController();
const { signal: sessionSignal } = lifetime;
const savingPanel = ref("");
async function savePanel(action) {
  if (!auth.isRoot || sessionSignal.aborted || savingPanel.value) return;
  savingPanel.value = panel.value;
  errorMsg.value = "";
  try {
    await action();
  } finally {
    savingPanel.value = "";
  }
}
const writeSettings = data => updateAdminApiSettings(data, sessionSignal);
const testConnection = (provider, config) => testAdminApiSettings(provider, config, sessionSignal);
const dashboardRead = requestChannel(lifetime.signal);
const guestbookRead = requestChannel(lifetime.signal);
const loading = ref(true);
const loadedAt = ref("");
const readFailed = ref(false);
onBeforeUnmount(() => lifetime.abort());

async function pickPanel(id) {
  if (panel.value !== id) await router.replace({ hash: "#" + id });
  await nextTick();
  if (!content.value) return;
  content.value.focus({ preventScroll: true });
  const top = content.value.getBoundingClientRect().top;
  if (top < 78 || top > window.innerHeight * .45) {
    content.value.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }
}
const message = useMessage();
const errorMsg = ref("");
watch(errorMsg, text => {
  if (text && !sessionSignal.aborted && window.scrollY > 150) message.error(text);
});
const testingProvider = ref("");
const rankingRefreshLoading = ref(false);
const testResults = reactive({});
const apiKeyHints = reactive({
  llm: "未配置",
  matchmaking: "未配置",
  research: "未配置",
  babeldoc: "未配置",
  zotero: "未配置",
});
const users = ref([]);
const invites = ref([]);
const trialCodes = ref([]);
const transactions = ref([]);
const guestbookEntries = ref([]);
const guestbookType = ref("all");
const guestbookPage = ref(1);
const guestbookTotalPages = ref(1);
const stats = reactive({
  users: 0,
  activeUsers: 0,
  activeInvites: 0,
  creditsIssued: 0,
  creditsSpent: 0,
});
const savedQuota = ref({});
const savingQuota = ref(false);
const passwordResetModalOpen = ref(false);
const passwordResetSubmitting = ref(false);
const passwordResetTarget = ref(null);
const passwordResetError = ref("");
const passwordResetForm = reactive({ password: "", confirmPassword: "" });
watch(passwordResetModalOpen, visible => {
  if (!visible) {
    passwordResetForm.password = "";
    passwordResetForm.confirmPassword = "";
    passwordResetTarget.value = null;
  }
});
const settings = reactive({
  translationCreditPerPage: 1,
  pptCreditPerTask: 10,
  moonlitCreditPerDraw: 3,
  matchmakingCreditPerReport: 2,
  imageLowCredits: 2,
  imageMediumCredits: 4,
  imageHighCredits: 8,
  dailyCheckinEnabled: true,
  dailyCheckinCredits: 2,
});
const inviteForm = reactive({
  code: "",
  credits: 10,
  maxUses: 1,
  expiresAt: "",
});
const apiForm = reactive({
  llm: { baseUrl: "", model: "", apiKey: "", protocol: "auto" },
  babeldoc: { baseUrl: "", model: "", apiKey: "" },
  zotero: { baseUrl: "", userId: "", apiKey: "" },
  research: {
    baseUrl: "https://api.tavily.com/search",
    apiKey: "",
    maxSearches: 4,
  },
});
const matchmakingForm = reactive({
  baseUrl: "",
  model: "",
  apiKey: "",
  protocol: "auto",
  tarotAiEnabled: false,
});
const matchmakingApiHint = ref("未配置");
const retention = reactive([
  { key: "pptRetention", title: "PPT 生成", unit: "条" },
  { key: "translationRetention", title: "文献翻译", unit: "条" },
  { key: "imageRetention", title: "GPT 生图", unit: "条" },
  { key: "presentationImageRetention", title: "演示生图素材", unit: "张" },
  { key: "matchmakingRetention", title: "占卜报告", unit: "份" },
]);
const changedRetention = computed(() => retention.filter(item => item.saved &&
  (item.maxPerUser !== item.saved.maxPerUser || item.maxTotal !== item.saved.maxTotal)));
function applyRetention(data) {
  for (const item of retention) {
    const saved = data?.[item.key];
    if (!saved || !Number.isInteger(saved.maxPerUser) || !Number.isInteger(saved.maxTotal)) continue;
    item.saved = { maxPerUser: saved.maxPerUser, maxTotal: saved.maxTotal };
    Object.assign(item, item.saved);
  }
}
const rankingForm = reactive({
  enabled: true,
  refreshIntervalHours: 24,
  manualCooldownMinutes: 30,
  weeklyLimit: 10,
  monthlyLimit: 10,
  aiSummaryEnabled: true,
});
const providerCards = [
  {
    key: "llm",
    name: "LLM 通用模型",
    description: "翻译、GitHub 摘要与通用文本任务（演示生成不使用）",
  },
  {
    key: "research",
    name: "Tavily 联网研究与配图",
    description:
      "为 PPTX/HTML 提供网页研究及图片候选，开放素材源同时补充可复用图片",
  },
  { key: "babeldoc", name: "BabelDOC 翻译", description: "PDF 排版翻译链路" },
  { key: "zotero", name: "Zotero 文献库", description: "文献缓存与附件代理" },
];
const statCards = computed(() => [
  {
    label: "注册账号", icon: PeopleOutline, target: "users-panel",
    value: formatAdminNumber(stats.users),
    hint: `${formatAdminNumber(stats.activeUsers)} 个账户正常`,
  },
  {
    label: "可用邀请码", icon: TicketOutline, target: "invites-panel",
    value: formatAdminNumber(stats.activeInvites),
    hint: "未撤销、未用尽且未过期",
  },
  {
    label: "累计入账", icon: WalletOutline, target: "transactions-panel", filter: "incoming",
    value: formatAdminNumber(stats.creditsIssued),
    hint: "含签到、赠送和退款",
  },
  {
    label: "累计扣费", icon: ReceiptOutline, target: "transactions-panel", filter: "SPEND",
    value: formatAdminNumber(stats.creditsSpent),
    hint: "未扣除后续返还",
  },
]);

function formatAdminNumber(value) {
  return new Intl.NumberFormat("zh-CN").format(Number(value || 0));
}

onMounted(() => { if (auth.isRoot) loadDashboard(); });
watch([panel, () => Boolean(loadedAt.value)], ([id, ready]) => {
  if (id === "community-panel" && ready) loadGuestbook(1);
  else guestbookRead.cancel();
});
async function loadDashboard() {
  if (lifetime.signal.aborted || !auth.isRoot) return;
  const signal = dashboardRead.begin();
  loading.value = true;
  readFailed.value = false;
  errorMsg.value = "";
  try {
    const res = await getAdminAccounts(signal);
    if (signal.aborted) return;
    const d = res.data;
    if (!d?.settings || !d.apiSettings || !d.users) throw new Error("后台数据不完整，请重试");
    users.value = d.users;
    invites.value = d.invites || [];
    trialCodes.value = d.matchmakingTrialCodes || [];
    transactions.value = d.transactions || [];
    Object.assign(stats, d.stats || {});
    // Account actions must not overwrite unsaved drafts in other panels.
    if (!loadedAt.value) {
      savedQuota.value = { ...d.settings };
      Object.assign(settings, d.settings);
      for (const { key } of visibilityItems) {
        visibilityForm[key] = d.apiSettings.visibility?.[key] || auth.visibility[key] || visibilityForm[key];
      }
      applyApiSettings(d.apiSettings);
    }
    loadedAt.value = new Date().toLocaleTimeString("zh-CN", { hour12: false });
  } catch (e) {
    if (signal.aborted) return;
    readFailed.value = true;
    errorMsg.value = e.message || "后台数据加载失败";
  } finally {
    if (!signal.aborted) loading.value = false;
  }
}

function applyCommonProviders(d) {
  for (const k of ["llm", "research", "babeldoc", "zotero"])
    if (d[k]) {
      apiForm[k].baseUrl = d[k].baseUrl || "";
      if ("model" in apiForm[k]) apiForm[k].model = d[k].model || "";
      if (k === "zotero") apiForm.zotero.userId = d[k].userId || "";
      if (k === "research")
        apiForm.research.maxSearches = Number(d[k].maxSearches || 4);
      apiForm[k].apiKey = "";
      apiKeyHints[k] = d[k].apiKeyHint || "未配置";
    }
  if (d.llm?.protocol)
    apiForm.llm.protocol = String(d.llm.protocol).toLowerCase();
}

function applyApiSettings(d = {}) {
  applyCommonProviders(d);
  applyMatchmakingSettings(d.matchmaking);
  applyAnnouncement(d.announcement);
  if (d.githubRanking) Object.assign(rankingForm, d.githubRanking);
  applyRetention(d);
  applyCodexPptSettings(d.codexPpt);
  applyImageGenerationSettings(d.imageGeneration);
}
function applyMatchmakingSettings(setting) {
  if (!setting) return;
  matchmakingForm.baseUrl = setting.baseUrl || "";
  matchmakingForm.model = setting.model || "";
  matchmakingForm.protocol = String(setting.protocol || "auto").toLowerCase();
  matchmakingForm.tarotAiEnabled = Boolean(setting.tarotAiEnabled);
  matchmakingForm.apiKey = "";
  matchmakingApiHint.value = setting.apiKeyHint || "未配置";
}
async function saveMatchmakingSettings() {
  try {
    const result = await writeSettings({ matchmaking: matchmakingForm });
    applyMatchmakingSettings(result.data?.matchmaking);
    message.success("月下占卜模型配置已保存");
  } catch (e) {
    errorMsg.value = e.message || "月下占卜模型配置保存失败";
  }
}
async function testMatchmakingConnection() {
  testingProvider.value = "matchmaking";
  testResults.matchmaking = { type: "info", text: "正在测试…" };
  try {
    const result =
      (await testConnection("matchmaking", matchmakingForm)).data || {};
    testResults.matchmaking = { type: "success", text: result.message || "连接成功", latencyMs: result.latencyMs };
  } catch (e) {
    testResults.matchmaking = { type: "error", text: e.message || "连接失败" };
  } finally {
    testingProvider.value = "";
  }
}
async function saveApiSettings() {
  try {
    applyCommonProviders((await writeSettings({ ...apiForm })).data || {});
    message.success("API 配置已保存");
  } catch (e) {
    errorMsg.value = e.message || "API 配置保存失败";
  }
}
async function testApiConnection(provider) {
  testingProvider.value = provider;
  testResults[provider] = { type: "info", text: "正在测试…" };
  try {
    const result =
      (await testConnection(provider, apiForm[provider])).data || {};
    testResults[provider] = {
      type: "success",
      text: result.message || "连接成功",
      latencyMs: result.latencyMs,
    };
  } catch (e) {
    testResults[provider] = { type: "error", text: e.message || "连接失败" };
  } finally {
    testingProvider.value = "";
  }
}
async function saveSettings() {
  if (savingQuota.value) return;
  const reading = panel.value === "matchmaking-billing-panel";
  const submitted = reading ? { ...savedQuota.value } : { ...settings };
  submitted.matchmakingCreditPerReport = (reading ? settings : savedQuota.value).matchmakingCreditPerReport;
  savingQuota.value = true;
  try {
    const updated = (await updateQuotaSettings(submitted, sessionSignal)).data;
    if (lifetime.signal.aborted) return;
    savedQuota.value = { ...updated };
    for (const [key, value] of Object.entries(updated)) {
      if ((key === "matchmakingCreditPerReport") === reading && settings[key] === submitted[key]) settings[key] = value;
    }
    message.success("计费规则已保存");
  } catch (e) {
    errorMsg.value = e.message || "保存失败";
  } finally { savingQuota.value = false; }
}
async function createInvite() {
  const expiry = inviteForm.expiresAt ? new Date(inviteForm.expiresAt) : null;
  if (expiry && (!Number.isFinite(expiry.getTime()) || expiry <= new Date())) {
    errorMsg.value = "过期时间需要晚于当前时间";
    return;
  }
  if (!Number.isInteger(inviteForm.credits) || !Number.isInteger(inviteForm.maxUses)) {
    errorMsg.value = "请填写赠送积分和最大使用次数";
    return;
  }
  try {
    const data = { ...inviteForm, expiresAt: expiry?.toISOString() || "" };
    const code = (await createInviteCode(data, sessionSignal)).data.code;
    if (sessionSignal.aborted) return;
    await copyCode(code, true);
    inviteForm.code = "";
    inviteForm.expiresAt = "";
    await loadDashboard();
  } catch (e) {
    errorMsg.value = e.name === "AbortError" ? "生成结果待确认，请刷新后查看邀请码管理" : e.message || "邀请码生成失败";
  }
}
async function copyCode(code, created = false) {
  if (!code) return;
  try {
    await navigator.clipboard.writeText(code);
    if (!sessionSignal.aborted) message.success(created ? "邀请码已生成并复制" : "邀请码已复制");
  } catch {
    if (!sessionSignal.aborted) message.warning(created ? "已生成。浏览器未允许复制，请到邀请码管理中手动复制" : "浏览器未允许复制，请选中邀请码手动复制");
  }
}
async function toggleTrialCode(code) {
  try {
    const expiresAt = code.expiresAt ? new Date(code.expiresAt).toISOString() : "";
    const result = await updateMatchmakingTrialCode(code.id, !code.enabled, expiresAt, sessionSignal);
    trialCodes.value = result.data || [];
  } catch (e) {
    errorMsg.value = e.message || "内测邀请码状态更新失败";
  }
}
function trialCodeStatus(code) { return resolveTrialCodeStatus(code); }
function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("zh-CN", { dateStyle: "short", timeStyle: "short" }).format(date);
}
async function toggleInvite(i) {
  try {
    await updateInviteStatus(
      i.id,
      !i.enabled,
      i.expires_at ? new Date(i.expires_at).toISOString() : "",
      sessionSignal,
    );
    await loadDashboard();
  } catch (e) {
    errorMsg.value = e.message || "邀请码状态更新失败";
  }
}
async function deleteInvite(i) {
  if (i.used_count !== 0 || !await confirmAction("删除这枚邀请码？", "未使用的邀请码将永久失效。", "确认删除") || lifetime.signal.aborted) return;
  try {
    await deleteInviteCode(i.id, sessionSignal);
    message.success("邀请码已删除");
    await loadDashboard();
  } catch (e) {
    errorMsg.value = e.message || "邀请码删除失败";
  }
}
function openPasswordReset(user) {
  passwordResetTarget.value = user;
  passwordResetForm.password = "";
  passwordResetForm.confirmPassword = "";
  passwordResetError.value = "";
  passwordResetModalOpen.value = true;
}
async function resetPassword() {
  const user = passwordResetTarget.value;
  if (!user || passwordResetSubmitting.value) return;
  if (passwordResetForm.password.length < 10) {
    passwordResetError.value = "新密码至少 10 位";
    return;
  }
  if (passwordResetForm.password !== passwordResetForm.confirmPassword) {
    passwordResetError.value = "两次输入的新密码不一致";
    return;
  }
  passwordResetSubmitting.value = true;
  passwordResetError.value = "";
  try {
    await resetAdminUserPassword(user.id, passwordResetForm.password, sessionSignal);
    passwordResetModalOpen.value = false;
    message.success("密码已重置，已退出该账户的所有登录会话");
    if (auth.user?.id === user.id) await auth.refresh();
  } catch (e) {
    passwordResetError.value = e.message || "密码重置失败";
  } finally {
    passwordResetSubmitting.value = false;
  }
}
function inviteStatus(i) {
  if (!i.enabled) return "已撤销";
  if (i.used_count >= i.max_uses) return "已用尽";
  if (i.expires_at && new Date(i.expires_at) <= new Date()) return "已过期";
  return "可使用";
}

async function loadGuestbook(nextPage = 1) {
  if (lifetime.signal.aborted) return;
  const signal = guestbookRead.begin();
  try {
    const data =
      (await getAdminGuestbookEntries(guestbookType.value, nextPage, signal)).data || {};
    if (signal.aborted) return;
    guestbookEntries.value = data.items || [];
    guestbookPage.value = Number(data.page || nextPage);
    guestbookTotalPages.value = Number(data.totalPages || 1);
  } catch (e) {
    if (!signal.aborted) errorMsg.value = e.message || "留言加载失败";
  }
}
async function deleteGuestbook(entry) {
  const detail = entry.parentId ? "删除后无法恢复。" : "回复、点赞和相关通知也会删除，无法恢复。";
  if (!await confirmAction(entry.parentId ? "删除这条回复？" : "删除这条留言？", detail, "确认删除") || lifetime.signal.aborted) return;
  try {
    await deleteAdminGuestbookEntry(entry.id, sessionSignal);
    message.success("留言已删除");
    await loadGuestbook(
      guestbookEntries.value.length === 1
        ? Math.max(1, guestbookPage.value - 1)
        : guestbookPage.value,
    );
  } catch (e) {
    errorMsg.value = e.message || "留言删除失败";
  }
}
function openGuestbookEntry(entry) {
  window.open(
    `/guestbook?entry=${encodeURIComponent(entry.id)}`,
    "_blank",
    "noopener",
  );
}
function formatGuestbookDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat("zh-CN", {
        dateStyle: "short",
        timeStyle: "short",
      }).format(date);
}

async function refreshGithubRanking() {
  rankingRefreshLoading.value = true;
  try {
    const res = await requestGithubRankingRefresh(sessionSignal);
    const data = res.data || {};
    message.info(data.message || res.message || "排行榜刷新请求已提交");
  } catch (e) {
    errorMsg.value = e.message || "排行榜刷新请求失败";
  } finally {
    rankingRefreshLoading.value = false;
  }
}
function applyAnnouncement(value) {
  if (value) Object.assign(announcementForm, value);
}
async function saveAnnouncement() {
  try {
    const data = (await writeSettings({ announcement: { ...announcementForm } })).data || {};
    applyAnnouncement(data.announcement);
    auth.announcement = { ...auth.announcement, ...(data.announcement || announcementForm) };
    message.success(announcementForm.enabled ? "公告已发布" : "公告已保存（未显示）");
  } catch (e) {
    errorMsg.value = e.message || "公告保存失败";
  }
}
async function saveVisibility() {
  try {
    await writeSettings({ visibility: visibilityForm });
    auth.visibility = { ...auth.visibility, ...visibilityForm };
    message.success("栏目可见范围已保存");
  } catch (e) {
    errorMsg.value = e.message || "可见范围保存失败";
  }
}
async function saveGithubRankingSettings() {
  try {
    const result = await writeSettings({ githubRanking: rankingForm });
    if (result.data?.githubRanking) Object.assign(rankingForm, result.data.githubRanking);
    message.success("排行榜配置已保存");
  } catch (e) {
    errorMsg.value = e.message || "排行榜配置保存失败";
  }
}
async function saveRetention() {
  const changes = changedRetention.value;
  if (!changes.length) return;
  if (changes.some(item => !Number.isInteger(item.maxPerUser) || !Number.isInteger(item.maxTotal))) {
    errorMsg.value = "请填写要保存的两项保留上限";
    return;
  }
  const data = Object.fromEntries(changes.map(({ key, maxPerUser, maxTotal }) => [key, { maxPerUser, maxTotal }]));
  const details = changes.map(item => item.title + "（每人 " + item.maxPerUser + "，全站 " + item.maxTotal + "）").join("、");
  if (!await confirmAction("应用新的保留上限？", details + "。超限历史文件可能被永久删除，无法恢复。", "确认保存", "返回") || sessionSignal.aborted) return;
  try {
    const result = await writeSettings(data);
    applyRetention(result.data);
    message.success("任务文件保留配置已保存");
  } catch (e) {
    errorMsg.value = e.message || "任务文件保留配置保存失败";
  }
}
const codexPptForm = reactive({
  model: "gpt-5.6-terra",
  reasoningEffort: "high",
  providerBaseUrl: "",
  apiKey: "",
});
const codexPptApiHint = ref("未配置");
const codexPptLocalCli = ref(false);
function applyCodexPptSettings(setting) {
  if (!setting) return;
  codexPptForm.model = setting.model || "gpt-5.6-terra";
  codexPptForm.reasoningEffort = setting.reasoningEffort || "high";
  codexPptForm.providerBaseUrl = setting.providerBaseUrl || "";
  codexPptForm.apiKey = "";
  codexPptLocalCli.value = Boolean(setting.localCli?.available);
  codexPptApiHint.value = codexPptLocalCli.value
    ? "本机 CLI 已登录"
    : setting.apiKeyHint || "未配置";
}
async function testCodexPptConnection() {
  testingProvider.value = "codexPpt";
  testResults.codexPpt = { type: "info", text: "正在启动临时 CLI…" };
  try {
    const result =
      (await testConnection("codexPpt", codexPptForm)).data || {};
    testResults.codexPpt = {
      type: "success",
      text: result.message || "连接成功",
      latencyMs: result.latencyMs,
    };
  } catch (e) {
    testResults.codexPpt = { type: "error", text: e.message || "连接失败" };
  } finally {
    testingProvider.value = "";
  }
}
async function saveCodexPptSettings() {
  try {
    const result = await writeSettings({ codexPpt: codexPptForm });
    applyCodexPptSettings(result.data?.codexPpt);
    message.success("Codex 演示配置已保存");
  } catch (e) {
    errorMsg.value = e.message || "Codex 演示配置保存失败";
  }
}
const imageGenerationForm = reactive({
  baseUrl: "https://api.openai.com/v1",
  model: "gpt-image-2",
  quality: "medium",
  maxImages: 3,
  apiKey: "",
});
const imageGenerationApiHint = ref("未配置");
function applyImageGenerationSettings(setting) {
  if (!setting) return;
  imageGenerationForm.baseUrl = setting.baseUrl || imageGenerationForm.baseUrl;
  imageGenerationForm.model = setting.model || "gpt-image-2";
  imageGenerationForm.quality = ["low", "medium", "high"].includes(
    setting.quality,
  )
    ? setting.quality
    : "medium";
  imageGenerationForm.maxImages = Math.min(
    10,
    Math.max(1, Number(setting.maxImages || 3)),
  );
  imageGenerationForm.apiKey = "";
  imageGenerationApiHint.value = setting.apiKeyHint || "未配置";
}
async function testImageGenerationConnection() {
  testingProvider.value = "imageGeneration";
  testResults.imageGeneration = { type: "info", text: "正在测试…" };
  try {
    const result =
      (await testConnection("imageGeneration", imageGenerationForm))
        .data || {};
    testResults.imageGeneration = {
      type: "success",
      text: result.message || "连接成功",
      latencyMs: result.latencyMs,
    };
  } catch (e) {
    testResults.imageGeneration = {
      type: "error",
      text: e.message || "连接失败",
    };
  } finally {
    testingProvider.value = "";
  }
}
async function saveImageGenerationSettings() {
  try {
    const result = await writeSettings({
      imageGeneration: imageGenerationForm,
    });
    applyImageGenerationSettings(result.data?.imageGeneration);
    message.success("GPT Image 2 配置已保存");
  } catch (e) {
    errorMsg.value = e.message || "GPT Image 2 配置保存失败";
  }
}
</script>
<style scoped lang="scss" src="./admin.scss"></style>
