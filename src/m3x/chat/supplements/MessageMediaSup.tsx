// src/m3x/chat/supplements/MessageMediaSup.tsx —— 补稿 C12 附件与媒体（批 10d：批准草案
// design-X1-412-sup-01-draft-c12-c16.html 的 C12 段，用户整体批准，已迁入 sup-01——DOM 契约
// 与静态中文以 sup-01 迁入段为准，chatSupplements.test.tsx 的手抄常量同文钉死）。
// 三个 .sup 分居三处挂载点（可见性由 #canvas[data-sup="c12-*"] 的切片规则放出，sup-01 同机制）：
//   TranscriptMediaSup（.sup-c12-tx，挂真实 #transcript 内——c12-transcript-media，
//     c12-lightbox 下作为灯箱背景语境同屏放出）；
//   ComposerAttachmentsSup（.sup-c12-att，挂真实 .comp-top 内——c12-composer-attachments）；
//   ImageLightboxSup（.sup-c12-lb，挂 #canvas 层——c12-lightbox，复用 SSOT .dialog-layer 层级）。
// 组件零内部状态、零样式（样式全部来自 s22-sup 切片）；草案页的「点击缩略图开灯箱 /
// 下载脉冲 / 移除附件 + 一键恢复」演示是评审行为，静态补稿保留其 DOM 契约
// （.c12-file-card.downloading / .c12-att-item.dismissed / .c12-att-reset.show 由切片规则承载）。
// 逻辑锚点（数据形状，只读，禁改）：ChatMessageImages.tsx（缩略图 + ImageLightbox:92-130）、
// ChatMessageFiles.tsx（下载卡：文件类型图标 + 名称省略 + 格式化体积 + 下载脉冲）、
// MarkdownImage.tsx（.md 内嵌图 blob 鉴权加载，失败降级内联胶囊无裂图）、
// ComposerAttachment.tsx + ChatComposer.tsx:397-412（待发附件托盘：图片/超限失败/文件 + onRemove）。
// Q19–Q20 落定（批准草案既定取舍）：图标复用 i-shield-alert / i-file / i-archive，
// 不增绘 i-image-off 与代码文件图标。
import type { CSSProperties } from 'react'

// —— 草案静态样例的图片 data URI（SVG 占位图，逐字取批准草案；W3 像素两侧同源） ——
const IMG_L2_LAYOUT = 'data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20640%20400%22%3E%20%3Cdefs%3E%20%3ClinearGradient%20id%3D%22bg1%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23e8f0e0%22%2F%3E%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23d4e3c5%22%2F%3E%20%3C%2FlinearGradient%3E%20%3C%2Fdefs%3E%20%3Crect%20width%3D%22640%22%20height%3D%22400%22%20rx%3D%2218%22%20fill%3D%22url(%23bg1)%22%2F%3E%20%3Crect%20x%3D%2220%22%20y%3D%2218%22%20width%3D%22600%22%20height%3D%2242%22%20rx%3D%2221%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%23ccdac0%22%2F%3E%20%3Ccircle%20cx%3D%2244%22%20cy%3D%2239%22%20r%3D%229%22%20fill%3D%22%232e7d43%22%2F%3E%20%3Crect%20x%3D%2264%22%20y%3D%2233%22%20width%3D%22120%22%20height%3D%2212%22%20rx%3D%226%22%20fill%3D%22%2320351f%22%20opacity%3D%22.75%22%2F%3E%20%3Crect%20x%3D%22460%22%20y%3D%2229%22%20width%3D%2270%22%20height%3D%2220%22%20rx%3D%2210%22%20fill%3D%22%23a7e79c%22%2F%3E%20%3Crect%20x%3D%22540%22%20y%3D%2229%22%20width%3D%2264%22%20height%3D%2220%22%20rx%3D%2210%22%20fill%3D%22%23fadfd0%22%2F%3E%20%3Crect%20x%3D%2232%22%20y%3D%2284%22%20width%3D%22270%22%20height%3D%22136%22%20rx%3D%2218%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%232e7d43%22%20stroke-width%3D%222%22%2F%3E%20%3Crect%20x%3D%2250%22%20y%3D%22102%22%20width%3D%22130%22%20height%3D%2214%22%20rx%3D%227%22%20fill%3D%22%2320351f%22%20opacity%3D%22.82%22%2F%3E%20%3Crect%20x%3D%2250%22%20y%3D%22126%22%20width%3D%22210%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.45%22%2F%3E%20%3Crect%20x%3D%2250%22%20y%3D%22144%22%20width%3D%22175%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.35%22%2F%3E%20%3Crect%20x%3D%2250%22%20y%3D%22176%22%20width%3D%2284%22%20height%3D%2224%22%20rx%3D%2212%22%20fill%3D%22%23a7e79c%22%2F%3E%20%3Crect%20x%3D%22144%22%20y%3D%22176%22%20width%3D%2276%22%20height%3D%2224%22%20rx%3D%2212%22%20fill%3D%22%23e2efc0%22%2F%3E%20%3Crect%20x%3D%22336%22%20y%3D%2284%22%20width%3D%22272%22%20height%3D%22136%22%20rx%3D%2218%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%23ccdac0%22%2F%3E%20%3Crect%20x%3D%22354%22%20y%3D%22102%22%20width%3D%22142%22%20height%3D%2214%22%20rx%3D%227%22%20fill%3D%22%2320351f%22%20opacity%3D%22.82%22%2F%3E%20%3Crect%20x%3D%22354%22%20y%3D%22126%22%20width%3D%22218%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.45%22%2F%3E%20%3Crect%20x%3D%22354%22%20y%3D%22144%22%20width%3D%22160%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.35%22%2F%3E%20%3Crect%20x%3D%22354%22%20y%3D%22176%22%20width%3D%2296%22%20height%3D%2224%22%20rx%3D%2212%22%20fill%3D%22%23fadfd0%22%2F%3E%20%3Crect%20x%3D%2232%22%20y%3D%22242%22%20width%3D%22576%22%20height%3D%22130%22%20rx%3D%2218%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%23ccdac0%22%2F%3E%20%3Crect%20x%3D%2254%22%20y%3D%22264%22%20width%3D%22160%22%20height%3D%2214%22%20rx%3D%227%22%20fill%3D%22%232e7d43%22%2F%3E%20%3Crect%20x%3D%2254%22%20y%3D%22290%22%20width%3D%22520%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.4%22%2F%3E%20%3Crect%20x%3D%2254%22%20y%3D%22310%22%20width%3D%22460%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.3%22%2F%3E%20%3Crect%20x%3D%2254%22%20y%3D%22330%22%20width%3D%22380%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.25%22%2F%3E%20%3C%2Fsvg%3E'
const IMG_DIFF_PASS = 'data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20640%20400%22%3E%20%3Crect%20width%3D%22640%22%20height%3D%22400%22%20rx%3D%2218%22%20fill%3D%22%23eef5e8%22%2F%3E%20%3Crect%20x%3D%2224%22%20y%3D%2224%22%20width%3D%22592%22%20height%3D%22352%22%20rx%3D%2216%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%23ccdac0%22%20stroke-width%3D%221.5%22%2F%3E%20%3Crect%20x%3D%2244%22%20y%3D%2244%22%20width%3D%22220%22%20height%3D%2216%22%20rx%3D%228%22%20fill%3D%22%2320351f%22%20opacity%3D%22.8%22%2F%3E%20%3Crect%20x%3D%22480%22%20y%3D%2240%22%20width%3D%2252%22%20height%3D%2224%22%20rx%3D%2212%22%20fill%3D%22%23a7e79c%22%2F%3E%20%3Crect%20x%3D%22540%22%20y%3D%2240%22%20width%3D%2252%22%20height%3D%2224%22%20rx%3D%2212%22%20fill%3D%22%23fbdbcf%22%2F%3E%20%3Crect%20x%3D%2244%22%20y%3D%2284%22%20width%3D%22552%22%20height%3D%2236%22%20rx%3D%228%22%20fill%3D%22%23e8f0e0%22%2F%3E%20%3Crect%20x%3D%2262%22%20y%3D%2297%22%20width%3D%22280%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.6%22%2F%3E%20%3Crect%20x%3D%2244%22%20y%3D%22132%22%20width%3D%22552%22%20height%3D%2240%22%20rx%3D%228%22%20fill%3D%22%23fbdbcf%22%20opacity%3D%22.75%22%2F%3E%20%3Crect%20x%3D%2262%22%20y%3D%22147%22%20width%3D%22360%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%238c1d18%22%20opacity%3D%22.75%22%2F%3E%20%3Crect%20x%3D%2244%22%20y%3D%22182%22%20width%3D%22552%22%20height%3D%2240%22%20rx%3D%228%22%20fill%3D%22%23a7e79c%22%20opacity%3D%22.65%22%2F%3E%20%3Crect%20x%3D%2262%22%20y%3D%22197%22%20width%3D%22420%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%2317532a%22%20opacity%3D%22.82%22%2F%3E%20%3Crect%20x%3D%2244%22%20y%3D%22232%22%20width%3D%22552%22%20height%3D%2240%22%20rx%3D%228%22%20fill%3D%22%23a7e79c%22%20opacity%3D%22.65%22%2F%3E%20%3Crect%20x%3D%2262%22%20y%3D%22247%22%20width%3D%22340%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%2317532a%22%20opacity%3D%22.82%22%2F%3E%20%3Crect%20x%3D%2244%22%20y%3D%22284%22%20width%3D%22552%22%20height%3D%2268%22%20rx%3D%2210%22%20fill%3D%22%23e8f0e0%22%2F%3E%20%3Crect%20x%3D%2262%22%20y%3D%22302%22%20width%3D%22240%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.5%22%2F%3E%20%3Crect%20x%3D%2262%22%20y%3D%22324%22%20width%3D%22320%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.35%22%2F%3E%20%3C%2Fsvg%3E'
const IMG_BENCHMARK = 'data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20720%20340%22%3E%20%3Crect%20width%3D%22720%22%20height%3D%22340%22%20rx%3D%2216%22%20fill%3D%22%23eef5e8%22%2F%3E%20%3Crect%20x%3D%2220%22%20y%3D%2220%22%20width%3D%22330%22%20height%3D%22300%22%20rx%3D%2214%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%23ccdac0%22%20stroke-width%3D%221.5%22%2F%3E%20%3Crect%20x%3D%22370%22%20y%3D%2220%22%20width%3D%22330%22%20height%3D%22300%22%20rx%3D%2214%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%232e7d43%22%20stroke-width%3D%222%22%2F%3E%20%3Crect%20x%3D%2240%22%20y%3D%2242%22%20width%3D%22128%22%20height%3D%2222%22%20rx%3D%2211%22%20fill%3D%22%23fadfd0%22%2F%3E%20%3Ctext%20x%3D%22104%22%20y%3D%2257%22%20font-family%3D%22system-ui%2Csans-serif%22%20font-size%3D%2212%22%20font-weight%3D%22700%22%20fill%3D%22%238a4a20%22%20text-anchor%3D%22middle%22%3EBefore%20%C2%B7%20%E5%85%A8%E9%87%8F%E9%87%8D%E6%B8%B2%E6%9F%93%3C%2Ftext%3E%20%3Crect%20x%3D%22390%22%20y%3D%2242%22%20width%3D%22144%22%20height%3D%2222%22%20rx%3D%2211%22%20fill%3D%22%23a7e79c%22%2F%3E%20%3Ctext%20x%3D%22462%22%20y%3D%2257%22%20font-family%3D%22system-ui%2Csans-serif%22%20font-size%3D%2212%22%20font-weight%3D%22700%22%20fill%3D%22%2317532a%22%20text-anchor%3D%22middle%22%3EAfter%20%C2%B7%20%E5%88%86%E6%AE%B5%E7%A8%B3%E5%AE%9A%E6%B8%B2%E6%9F%93%3C%2Ftext%3E%20%3Crect%20x%3D%2240%22%20y%3D%2284%22%20width%3D%22286%22%20height%3D%2244%22%20rx%3D%2210%22%20fill%3D%22%23e8f0e0%22%2F%3E%20%3Crect%20x%3D%2240%22%20y%3D%22140%22%20width%3D%22286%22%20height%3D%2244%22%20rx%3D%2210%22%20fill%3D%22%23fbdbcf%22%20opacity%3D%22.7%22%2F%3E%20%3Crect%20x%3D%2240%22%20y%3D%22196%22%20width%3D%22286%22%20height%3D%2244%22%20rx%3D%2210%22%20fill%3D%22%23fbdbcf%22%20opacity%3D%22.7%22%2F%3E%20%3Ctext%20x%3D%2256%22%20y%3D%22110%22%20font-family%3D%22monospace%22%20font-size%3D%2212%22%20fill%3D%22%233e4d37%22%3Eblock%20%231%20repainted%20(14.2%20ms)%3C%2Ftext%3E%20%3Ctext%20x%3D%2256%22%20y%3D%22166%22%20font-family%3D%22monospace%22%20font-size%3D%2212%22%20fill%3D%22%238c1d18%22%3Eblock%20%232%20jitter%20(28.6%20ms)%3C%2Ftext%3E%20%3Ctext%20x%3D%2256%22%20y%3D%22222%22%20font-family%3D%22monospace%22%20font-size%3D%2212%22%20fill%3D%22%238c1d18%22%3Ecode%20AST%20re-tokenized%3C%2Ftext%3E%20%3Crect%20x%3D%2240%22%20y%3D%22258%22%20width%3D%22200%22%20height%3D%2234%22%20rx%3D%2210%22%20fill%3D%22%23e0ead8%22%2F%3E%20%3Ctext%20x%3D%2256%22%20y%3D%22279%22%20font-family%3D%22system-ui%2Csans-serif%22%20font-size%3D%2212%22%20font-weight%3D%22600%22%20fill%3D%22%233e4d37%22%3E%E5%B8%A7%E8%80%97%E6%97%B6%20P95%3A%2042.8%20ms%3C%2Ftext%3E%20%3Crect%20x%3D%22390%22%20y%3D%2284%22%20width%3D%22286%22%20height%3D%2244%22%20rx%3D%2210%22%20fill%3D%22%23e2efc0%22%2F%3E%20%3Crect%20x%3D%22390%22%20y%3D%22140%22%20width%3D%22286%22%20height%3D%2244%22%20rx%3D%2210%22%20fill%3D%22%23e2efc0%22%2F%3E%20%3Crect%20x%3D%22390%22%20y%3D%22196%22%20width%3D%22286%22%20height%3D%2244%22%20rx%3D%2210%22%20fill%3D%22%23e8f0e0%22%20stroke%3D%22%232e7d43%22%20stroke-dasharray%3D%225%204%22%2F%3E%20%3Ctext%20x%3D%22406%22%20y%3D%22110%22%20font-family%3D%22monospace%22%20font-size%3D%2212%22%20fill%3D%22%2317532a%22%3Esettled%20%231%20memoized%20(0.0%20ms)%3C%2Ftext%3E%20%3Ctext%20x%3D%22406%22%20y%3D%22166%22%20font-family%3D%22monospace%22%20font-size%3D%2212%22%20fill%3D%22%2317532a%22%3Esettled%20%232%20memoized%20(0.0%20ms)%3C%2Ftext%3E%20%3Ctext%20x%3D%22406%22%20y%3D%22222%22%20font-family%3D%22monospace%22%20font-size%3D%2212%22%20fill%3D%22%2320351f%22%3Epending%20tail%20only%20(2.1%20ms)%3C%2Ftext%3E%20%3Crect%20x%3D%22390%22%20y%3D%22258%22%20width%3D%22210%22%20height%3D%2234%22%20rx%3D%2210%22%20fill%3D%22%23a7e79c%22%2F%3E%20%3Ctext%20x%3D%22406%22%20y%3D%22279%22%20font-family%3D%22system-ui%2Csans-serif%22%20font-size%3D%2212%22%20font-weight%3D%22700%22%20fill%3D%22%2317532a%22%3E%E5%B8%A7%E8%80%97%E6%97%B6%20P95%3A%203.4%20ms%20(-92%25)%3C%2Ftext%3E%20%3C%2Fsvg%3E'

// 下载卡图标按扩展名派生（锚点 ChatMessageFiles 的文件类型图标语义：压缩包 i-archive、其余 i-file）。
const fileIcon = (name: string): string => (/\.(zip|tar|gz|7z|rar)$/i.test(name) ? '#i-archive' : '#i-file')

/** 一张下载卡（锚点 ChatMessageFiles：图标 + 名称省略 + 格式化体积 + 下载钮）。 */
export type MediaFileData = {
  name: string
  /** 格式化体积（data-file-size 语义；下载中瞬态文案由切片/产品承接）。 */
  size: string
  onDownload?: () => void
}

/** 一张待发附件（锚点 ComposerAttachment：图片可开灯箱 / 超限失败 / 非图片文件 + onRemove）。 */
export type PendingAttachmentData =
  | { kind: 'image'; name: string; src: string; meta: string; error?: string; onRemove?: () => void }
  | { kind: 'file'; name: string; size: string; onRemove?: () => void }

/** 补稿 C12 · 转录内图片与下载卡（.sup-c12-tx）：用户缩略图 + 失败占位 + 下载卡 + Markdown 内嵌图与失败胶囊。 */
export function TranscriptMediaSup() {
  return (
    <div className="sup sup-c12-tx">
      <div className="c12-user-turn">
        <div className="c12-u-imgs" aria-label="用户附加图片">
          <button className="c12-img-thumb" type="button" data-lb-open="" data-lb-title="canvas-l2-layout.png" data-lb-meta="640 × 400 · PNG · 184 KB" data-lb-src={IMG_L2_LAYOUT} aria-label="展开 canvas-l2-layout.png">
            <img src={IMG_L2_LAYOUT} alt="canvas-l2-layout.png" />
            <span className="c12-zoom-tag" aria-hidden="true"><svg className="ic"><use href="#i-maximize" /></svg></span>
          </button>
          <button className="c12-img-thumb" type="button" data-lb-open="" data-lb-title="diff-regression-pass.png" data-lb-meta="640 × 400 · PNG · 128 KB" data-lb-src={IMG_DIFF_PASS} aria-label="展开 diff-regression-pass.png">
            <img src={IMG_DIFF_PASS} alt="diff-regression-pass.png" />
            <span className="c12-zoom-tag" aria-hidden="true"><svg className="ic"><use href="#i-maximize" /></svg></span>
          </button>
          <div className="c12-img-fail" role="img" aria-label="old-wireframe.png 加载失败">
            <svg className="ic" aria-hidden="true"><use href="#i-shield-alert" /></svg>
            <span className="c12-img-fail-name" title="old-wireframe.png">old-wireframe.png</span>
          </div>
        </div>
        <div className="c12-u-files" aria-label="用户附加文件">
          <MediaFileCard file={{ name: 'streamingMarkdown.ts', size: '14 KB' }} />
          <MediaFileCard file={{ name: 'parity-bundle-2026.zip', size: '2.4 MB' }} />
        </div>
        <div className="msg-user">这是我刚才截的两张基准图和打包日志，帮我对比一下分段渲染前后的帧耗时。</div>
      </div>

      <div className="msg-ai" style={{ '--na': 'var(--a1)' } as CSSProperties}>
        <span className="ava"><svg className="ic s18"><use href="#i-claude" /></svg></span>
        <div className="ai-body">
          <div className="md">
            <p>已根据你上传的基准图与 <code>streamingMarkdown.ts</code> 生成前后对比图（点击下方图片可在全屏灯箱中放大检视）：</p>
            <button className="c12-md-img-btn" type="button" data-lb-open="" data-lb-title="streaming-markdown-benchmark.svg" data-lb-meta="720 × 340 · 工作区文件 · docs/bench/streaming-markdown-benchmark.svg" data-lb-src={IMG_BENCHMARK} aria-label="展开 streaming-markdown-benchmark.svg">
              <img src={IMG_BENCHMARK} alt="流式 Markdown 分段渲染前后帧耗时对比" />
              <span className="c12-md-img-cap">
                <span>流式 Markdown 分段渲染前后帧耗时对比（点击放大）</span>
                <svg className="ic" aria-hidden="true"><use href="#i-maximize" /></svg>
              </span>
            </button>
            <p>另外检测到 Markdown 中引用的旧路径已失效，锚点 <code>MarkdownImage</code> 会降级为内联失败胶囊而非裂图：</p>
            <span className="c12-md-img-err" title="docs/screenshots/legacy-v1-missing.png">
              <svg className="ic" aria-hidden="true"><use href="#i-shield-alert" /></svg>
              <span>docs/screenshots/legacy-v1-missing.png</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

/** 下载卡（data-file-dl 的下载中瞬态 .downloading 由切片规则承载，组件零状态）。 */
function MediaFileCard({ file }: { file: MediaFileData }) {
  return (
    <button className="c12-file-card" type="button" data-file-dl="" aria-label={`下载 ${file.name}`} onClick={file.onDownload}>
      <span className="c12-file-ic" aria-hidden="true"><svg className="ic"><use href={fileIcon(file.name)} /></svg></span>
      <span className="c12-file-meta">
        <span className="c12-file-name" title={file.name}>{file.name}</span>
        <span className="c12-file-size" data-file-size={file.size}>{file.size}</span>
      </span>
      <span className="c12-file-dl" aria-hidden="true"><svg className="ic"><use href="#i-download" /></svg></span>
    </button>
  )
}

/** 补稿 C12 · Composer 待发混合附件（.sup-c12-att）：图片缩略图 + 超限失败 + 文件卡 + 一键恢复钮。 */
export function ComposerAttachmentsSup({ items = DEMO_PENDING_ATTACHMENTS }: { items?: ReadonlyArray<PendingAttachmentData> }) {
  return (
    <div className="sup sup-c12-att" id="c12AttGroup">
      <div className="c12-att-tray" aria-label="已附加 4 个文件">
        {items.map((item, i) =>
          item.kind === 'image' ? (
            <div key={i} className={`c12-comp-img${item.error ? ' has-err' : ''} c12-att-item`} data-att-item="">
              <button className="c12-comp-thumb" type="button" data-lb-open="" data-lb-title={item.name} data-lb-meta={item.meta} data-lb-src={item.src} aria-label={`展开 ${item.name}`}>
                <img src={item.src} alt={item.name} />
              </button>
              {item.error ? (
                <div className="c12-comp-errbar"><svg className="ic" aria-hidden="true"><use href="#i-shield-alert" /></svg><span>{item.error}</span></div>
              ) : null}
              <button className="c12-att-rm" type="button" data-att-rm="" title={`移除 ${item.name}`} aria-label={`移除 ${item.name}`} onClick={item.onRemove}><svg className="ic"><use href="#i-close" /></svg></button>
            </div>
          ) : (
            <div key={i} className="c12-comp-file c12-att-item" data-att-item="">
              <span className="c12-file-ic" aria-hidden="true"><svg className="ic"><use href={fileIcon(item.name)} /></svg></span>
              <div className="c12-file-meta">
                <span className="c12-file-name" title={item.name}>{item.name}</span>
                <span className="c12-file-size">{item.size}</span>
              </div>
              <button className="c12-comp-file-rm" type="button" data-att-rm="" title={`移除 ${item.name}`} aria-label={`移除 ${item.name}`} onClick={item.onRemove}><svg className="ic"><use href="#i-close" /></svg></button>
            </div>
          ),
        )}
      </div>
      <button className="btn btn-outlined sm c12-att-reset" id="c12AttReset" type="button">恢复演示附件</button>
    </div>
  )
}

// 草案静态样例（c12-composer-attachments：图片 + 超限失败图 + 两个非图片文件，文案逐字）。
const DEMO_PENDING_ATTACHMENTS: ReadonlyArray<PendingAttachmentData> = [
  { kind: 'image', name: 'canvas-l2-layout.png', src: IMG_L2_LAYOUT, meta: '待发送图片 · 640 × 400 · 184 KB' },
  { kind: 'image', name: 'raw-capture-4k.png', src: IMG_DIFF_PASS, meta: '校验失败 · 超出单图大小上限', error: '超限' },
  { kind: 'file', name: 'trace-2026-12-02.json', size: '42 KB' },
  { kind: 'file', name: 'm3x-parity-snapshots.zip', size: '1.4 MB' },
]

/** 补稿 C12 · 全屏图片灯箱（.sup-c12-lb，#canvas 层）：深色遮罩 + 顶栏信息 + 下载/关闭 + 大图。 */
export function ImageLightboxSup({
  title = 'streaming-markdown-benchmark.svg',
  meta = '720 × 340 · 工作区文件 · 点击遮罩或按 Esc 关闭',
  src = IMG_BENCHMARK,
  alt = 'streaming-markdown-benchmark.svg',
  onDownload,
  onClose,
}: {
  title?: string
  meta?: string
  src?: string
  alt?: string
  onDownload?: () => void
  onClose?: () => void
}) {
  return (
    <div className="sup dialog-layer lb-layer sup-c12-lb" id="c12Lightbox" role="dialog" aria-modal="true" aria-label="图片预览灯箱">
      <div className="lb-scrim" id="c12LbScrim" onClick={onClose}></div>
      <div className="lb-shell">
        <div className="lb-bar">
          <div className="lb-info">
            <div className="lb-title" id="c12LbTitle">{title}</div>
            <div className="lb-sub" id="c12LbMeta">{meta}</div>
          </div>
          <div className="lb-act">
            <button className="lb-btn" id="c12LbDownload" type="button" title="下载原图" aria-label="下载原图" onClick={onDownload}><svg className="ic"><use href="#i-download" /></svg></button>
            <button className="lb-btn" id="c12LbClose" type="button" title="关闭图片预览" aria-label="关闭图片预览" onClick={onClose}><svg className="ic"><use href="#i-close" /></svg></button>
          </div>
        </div>
        <div className="lb-stage" id="c12LbStage">
          <img className="lb-img" id="c12LbImg" src={src} alt={alt} />
        </div>
      </div>
    </div>
  )
}
