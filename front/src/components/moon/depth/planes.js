import variants from "@/data/moonlitVariants.json";
import optics from "./optics.json";

const layers = ["background", "subject", "effects", "lineart", "text"];

function depthSettings(config, id) {
  if (id !== `${config.cardId}-${config.themeId}`) throw new Error("原画版本不匹配");
  const p = config.parameters;
  // The source gives the hanging figures very little travel so the figure and
  // its reflection stay aligned. Bound the extra depth of the underwater set.
  const coefficient = (value, low, high) => {
    if (!Number.isFinite(value)) throw new Error("缺少景深配置");
    return Math.max(low, Math.min(high, value));
  };
  return {
    "--far": coefficient(p.backgroundDepth * 16, -1.9, 0),
    "--near": coefficient(p.subjectDepth * 9, 0, 1.9),
    "--fleck": coefficient(p.effectsDepth * 8, 0, 2.8),
    "--subject-size": coefficient(1.042 / p.subjectScale, .99, 1.05),
  };
}

export function openPlanes(id, original) {
  const controller = new AbortController();
  const { signal } = controller;
  const urls = [];
  let timeout;
  function dispose() {
    clearTimeout(timeout);
    controller.abort();
    urls.forEach(url => URL.revokeObjectURL(url));
    urls.length = 0;
  }

  async function load() {
    const card = variants.cards.find(item => item.variantId === id);
    const folder = card?.viewerUrl.split("?")[0];
    if (!folder || !/^\/tarot\/flashcards\/v\d+\/major-\d{2}\/theme-0[1-5]\/$/.test(folder)) {
      throw new Error("未知牌面");
    }
    async function request(file) {
      const response = await fetch(file, { signal, mode: "same-origin", redirect: "error", cache: "force-cache" });
      if (!response.ok) throw new Error("原画暂不可用");
      return response;
    }
    timeout = setTimeout(() => controller.abort(), 45000);
    try {
      const config = original
        ? await (await request(folder + "card-config.json")).json()
        : { cardId:card.cardId, themeId:card.themeId, parameters:optics[id] };
      const geometry = depthSettings(config, id);
      const images = {};
      // Keep two requests in flight at most. Stop fetching the instant the selection changes.
      const queue = layers.slice();
      async function next() {
        while (queue.length && !signal.aborted) {
          const layer = queue.shift();
          const png = original || layer === "lineart";
          const file = png ? folder + `assets/${layer}.png` : `/tarot/cinema/depth/${id}/${layer}.webp`;
          const blob = await (await request(file)).blob();
          if (signal.aborted || blob.type !== (png ? "image/png" : "image/webp")) throw new Error("图层读取失败");
          const url = URL.createObjectURL(blob);
          urls.push(url);
          images[layer] = url;
        }
      }
      await Promise.all([next(), next()]);
      if (signal.aborted) throw new Error("图层加载中断");
      return { geometry, images };
    } finally {
      clearTimeout(timeout);
    }
  }

  return { load, dispose };
}
