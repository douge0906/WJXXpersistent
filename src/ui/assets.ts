// 万劫问仙 · 美术工坊（查看素材生成管线产物与配置说明）
import { button, el } from './dom';

interface GenAsset {
  key: string;
  kind: string;
  prompt: string;
  model: string;
  size: string;
  file: string;
  source: 'api' | 'placeholder' | string;
  generatedAt: string;
}

interface GenManifest {
  updatedAt?: string;
  style?: string;
  assets?: Record<string, GenAsset>;
}

const KIND_LABELS: Record<string, string> = {
  textures: '地表与天空贴图',
  portraits: '人物立绘',
  beasts: '灵兽设定',
  items: '丹药与器物图标',
  runes: '符纹与阵图',
  ui: '界面底纹',
};

export function createAssetsModal(opts: { onClose(): void }): { root: HTMLDivElement; destroy(): void } {
  const root = el('div', { className: 'modal-backdrop', attrs: { id: 'assets-modal' } });
  const panel = el('div', { className: 'modal panel assets-panel' });
  root.appendChild(panel);

  const header = el('div', { className: 'modal-header' }, [
    el('div', { className: 'modal-title', text: '美术工坊' }),
    button('关闭', 'btn btn-small', () => opts.onClose(), { id: 'btn-assets-close' }),
  ]);
  panel.appendChild(header);

  const body = el('div', { className: 'assets-body', attrs: { id: 'assets-body' } });
  panel.appendChild(body);

  body.appendChild(el('div', { className: 'hint', text: '正在读取素材清单…' }));

  let destroyed = false;
  void (async () => {
    try {
      const res = await fetch('/assets/gen/manifest.json');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const manifest = (await res.json()) as GenManifest;
      if (destroyed) return;
      body.innerHTML = '';
      const assets = Object.values(manifest.assets ?? {}).filter(
        (a): a is GenAsset => Boolean(a && typeof a === 'object' && typeof a.key === 'string' && a.key.length > 0),
      );
      const apiCount = assets.filter((a) => a.source === 'api').length;
      const procCount = assets.filter((a) => a.source === 'procedural').length;
      const phCount = assets.length - apiCount - procCount;
      body.appendChild(
        el('div', {
          className: 'hint',
          text: `共 ${assets.length} 项素材：真实生成 ${apiCount} 项，程序化 ${procCount} 项，占位 ${phCount} 项。生成命令：node scripts/gen_assets.mjs --kind all（配置 VITE_IMAGE_API_* 后可加 --source api 走真实图像 API）`,
        }),
      );
      const kinds = Array.from(new Set(assets.map((a) => a.kind)));
      for (const kind of kinds) {
        const list = assets.filter((a) => a.kind === kind);
        body.appendChild(el('div', { className: 'assets-kind', text: `【${KIND_LABELS[kind] ?? kind}】${list.length} 项` }));
        const grid = el('div', { className: 'assets-grid' });
        for (const a of list) {
          const card = el('div', { className: 'assets-card' });
          const img = document.createElement('img');
          img.src = `/${a.file}`;
          img.alt = a.key;
          img.loading = 'lazy';
          img.onerror = () => {
            img.style.display = 'none';
          };
          card.appendChild(img);
          card.appendChild(el('div', { className: 'assets-key', text: a.key }));
          const srcClass = a.source === 'api' ? 'assets-src-api' : a.source === 'procedural' ? 'assets-src-proc' : 'assets-src-ph';
          const srcText = a.source === 'api' ? `已生成 · ${a.model}` : a.source === 'procedural' ? '程序化 · 本地绘制' : '占位 · 待出图';
          card.appendChild(el('div', { className: `assets-src ${srcClass}`, text: srcText }));
          grid.appendChild(card);
        }
        body.appendChild(grid);
      }
    } catch (err) {
      if (destroyed) return;
      body.innerHTML = '';
      body.appendChild(
        el('div', {
          className: 'error-box',
          text: `素材清单读取失败：${err instanceof Error ? err.message : String(err)}（先运行 node scripts/gen_assets.mjs）`,
        }),
      );
    }
  })();

  return {
    root,
    destroy() {
      destroyed = true;
      root.remove();
    },
  };
}
