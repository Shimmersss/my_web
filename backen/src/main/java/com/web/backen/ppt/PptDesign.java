package com.web.backen.ppt;

import java.util.List;

/** UI references for the existing PPTD keys. A generated deck still uses the worker's own layout. */
record PptDesign(String id, String displayName, String family, String description, List<String> palette) {
    // Accent, cover background, secondary accent, paper and ink.
    private static PptDesign design(String id, String name, String family, String description, String colors) {
        return new PptDesign(id, name, family, description, List.of(colors.split(" ")));
    }

    static final List<PptDesign> ALL = List.of(
            design("blue-line-courseware", "蓝线讲义", "学术", "用细线和蓝色标题区分知识点，适合课程讲义与教学演示。", "185DB5 F2F7FE 66B3D1 FFFFFF 173555"),
            design("color-stripes-documentary", "彩条纪实", "创意", "为纪实照片和项目回顾加入彩色章节标识。", "C33F35 FBEFD9 13777C FFFDF9 2F343A"),
            design("cream-collage", "奶油拼贴", "创意", "柔和的纸色与拼贴构图，适合灵感提案与作品展示。", "AF573B FBF0D7 71844C FFFBF5 45332C"),
            design("dark-themed-data", "暗夜数据", "分析", "用深色背景托起图表，突出关键数据与对比。", "78B7FE 15233A F3AD5D 1C2A43 F5F8FF"),
            design("dusk-violet-consulting", "暮紫咨询", "商务", "紫色层级与简洁的框架图，适合战略咨询与决策建议。", "7151A0 EEEAF7 B77043 FDFBFF 2C2144"),
            design("fresh-brand", "清新品牌", "创意", "明亮的色块与大幅留白，适合品牌故事和活动推广。", "167164 E2F3EC E67D5F F8FEFB 173E39"),
            design("gold-orange-type-journal", "金橙画刊", "创意", "用橙色大标题和杂志式排版讲述专题故事。", "B8490A FBE7BE 282523 FFF9ED 2B2623"),
            design("honey-orange-memo", "蜜橙简报", "商务", "温暖的橙色标注，适合周会简报与行动计划。", "A6450C FFF3D8 DDA236 FFFCF4 4B2C19"),
            design("indigo-due-diligence", "靛蓝尽调", "分析", "严谨的靛蓝分区，适合投资尽调、行业分析与证据梳理。", "384B9E F0F3FD DB9137 FFFFFF 17224C"),
            design("ink-green-market-trends", "墨绿市场", "分析", "用深绿组织市场趋势、研究结论与增长预测。", "12624C E6F0E5 C49535 FBFFF8 132F28"),
            design("lead-gray-quarterly", "铅灰季报", "商务", "中性灰与精细分隔线，适合经营复盘和财务季报。", "415569 EDF0F3 887144 FFFFFF 23313E"),
            design("light-blue-product", "浅蓝产品", "科技", "清爽的浅蓝底，适合产品亮点、流程和功能截图。", "0D5E9D E3F4FF 21ADAB F7FCFF 123E59"),
            design("lime-coral-workshop", "青柠工坊", "创意", "青柠与珊瑚色交替强调，适合工作坊与团队共创。", "55711A F2F8D5 E56348 FFFEF7 313821"),
            design("minimal-red-academic", "朱红学术", "学术", "白底与朱红重点标记，适合论文答辩和组会展示。", "B22D32 FFFAF8 555F6B FFFFFF 252832"),
            design("mint-green-training", "薄荷培训", "学术", "用薄荷绿引导学习步骤，适合培训课程与操作说明。", "08604E E2F7EC 5A92AB F6FFFB 103F35"),
            design("navy-cyan-technology", "深蓝科技", "科技", "深蓝底与青色高光，适合技术方案、系统架构与产品展示。", "57DAF5 092944 9DEAC6 F1F8FF 112D47"),
            design("navy-gold-corporate", "藏蓝鎏金", "商务", "藏蓝与金色组合，适合公司介绍与年度报告。", "E8BD76 152A48 A2B9CF F8F6EE 132442"),
            design("neon-cyberpunk", "霓虹未来", "科技", "荧光色与深色网格，适合数字艺术与前沿技术演示。", "68F6DF 191532 E482EF 242044 F6F0FF"),
            design("orange-black-launch", "橙黑发布", "科技", "强对比和大字号突出新品发布与核心卖点。", "FF8649 231F1D FFE2AA FCF5F1 292220"),
            design("paper-blue-research", "纸蓝研究", "学术", "纸张底色配沉静的蓝色，适合文献综述和科研报告。", "244F87 F2F2EB 836345 FDFDF9 18314C"),
            design("peach-rose-story", "桃粉叙事", "创意", "用桃色和玫瑰色营造柔和的人物与生活叙事。", "A73E53 FFE9E0 DE9B66 FFF9F6 52303A"),
            design("purple-gradient-ai", "紫光智能", "科技", "渐变紫与浅色字，适合 AI 产品和模型演示。", "D0BBFF 321D63 80E7F8 F6F3FE 2D1749"),
            design("red-black-editorial", "红黑社论", "创意", "鲜明的红黑标题与编辑式网格，适合观点和评论。", "B42126 F8F5EB 24272B FFFDF9 16181D"),
            design("sand-brown-heritage", "砂岩人文", "创意", "沉稳的砂岩色调，适合历史、文化与遗产主题。", "804524 F1E5CE 956D37 FDF8EF 462E23"),
            design("sky-blue-education", "晴空课堂", "学术", "轻快的天蓝色配图文分区，适合科普和课堂演示。", "156B9C E3F6FF F4AD45 F9FDFF 143550"),
            design("slate-teal-analytics", "青岩分析", "分析", "用青色标注趋势，在石板灰背景上呈现关键指标。", "6FDDD3 203642 F5C471 F3F9FA 1F3441"),
            design("soft-pink-brand", "柔粉品牌", "创意", "淡粉基调与柔和留白，适合消费品和生活方式提案。", "9B3E67 F9EAF1 93725F FFFBFD 43233A"),
            design("teal-grid-engineering", "青绿工程", "科技", "网格布局梳理工程结构、系统流程和参数。", "08686A E2F0EF B86936 F8FCFC 0A3437"),
            design("warm-yellow-business", "暖黄商业", "商务", "温暖明亮的黄色，适合商业计划和团队成果汇报。", "7D4811 FFEAB5 C66B32 FFFDF5 3F321D"),
            design("white-blue-medical", "蓝白医学", "学术", "简洁的蓝白配色，适合医学教学、案例和研究展示。", "236299 F7FBFE 1D908F FFFFFF 193852")
    );
}
