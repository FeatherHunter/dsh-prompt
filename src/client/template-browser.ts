/**
 * 模板浏览组件（面板 + 设置页共用）（#171 N6：可 import 者 —— entry-button、index、remote-sheet、settings-links、settings-page、smart-card、update-client、workspace-picker）。
 * 跑浏览器 bundle 线；禁被 src/update/host 进口（DO-NOT-IMPORT），禁跨运行时进口。
 */
/**
 * dsh-prompt — 模板浏览组件（面板 popover 与设置页共用）
 * #4 交互定稿：tabs（阶段）+ 领域筛选 + 搜索；面板单击插入（光标处/末尾、不覆盖、自动聚焦）；
 * 设置页为纯管理面（#61）：行点击不执行插入、不涨用量；管理动作只走图钉/编辑/删除/复制按钮。
 * 插入后自动关闭；编辑/删除/新增时保持打开；hover 快捷操作；＋弹窗新增；删除二次确认；预制可复制为自定义。
 * #13 bottom-up：compact 浮层（⚡Prompt 悬浮列表）改 bottom-up——最常用在底部，未使用在顶部；置顶簇在底部；打开自动滚到底部。
 * 设置页（compact=false）保持原 Top-down。
 * #22 决议（用户 2026-09-09 裁定）：悬浮列表公式（用量升序→同分置顶贴底→pin 序→预制顺序/createdAt）
 * 为统一下底座，智能卡以评分为主键套用同一门公式；设置页（Q2=C）与 /prompt（Q6=A）保留降序为例外。
 * #68 终式（2026-09-15）：悬浮列表改为置顶簇聚底（分区主键→分区内用量升序→同用量 pin 序→末键）；
 * 设置页与 /prompt 忽略置顶、只留用量降序（置顶仅悬浮列表生效）。
 * #23 统一标签：筛选语义统一为标签包含（matchLabel），行内展示完整标签串（labelString）。
 * #70 P6a（2026-09-15）：云整行单选互斥——[全部][预制][自定义]+行动词同行单选，所有 pill 同时只能选中一个；
 * 全部/无选择=不过滤；预制=仅内置（t.builtin）；自定义=仅自建（!t.builtin）；行动词=matchLabel 单选包含（跨内置自建）；
 * 点已选项回无选择（toggle）。P5a 双维 AND 已推翻（负责人 redirect2）。
 */
import type { PromptTemplate } from './templates'
import { PRESET_TEMPLATES, getPresetById } from './templates'
import {
  allTemplates, sortedTemplates, sortedTemplatesBottomUp, templateLabels, matchLabel,
  allKnownLabels, normalizeLabels, validateLabels, isPinned, togglePin, canPinMore, LABEL_FALLBACK,
  addCustom, updateCustom, removeCustom, copyPresetToCustom, bumpUsage, loadUsage, templateHaystack, MAX_BODY,
  trimBodyEdges, firstLineIntro, oneLinePreview, stripCursorMarkers, CURSOR_MARKER,
  inkColorOf, inkOutlineOf, relativeLuminance, INK_PICK_L_MIN, INK_PICK_L_MAX,
  ensureLoaded, subscribeStore, loadHidePreset, saveHidePreset, visibleTemplates, loadHoverTrigger, saveHoverTrigger,
} from './template-library'
import { setPanelOpen, schedulePanelClose, cancelPanelClose, setHoverCloseSuppressed } from './panel-visibility'
import { getRemotePrefs, getEnvOrientation, subscribeRemote, ensureRemoteLoaded, isRemoteLoaded } from './remote-mode'
import {
  deriveRemoteOrientation, resolveEffectiveOrientation, computeRemoteView, remoteSizeScale,
  normalizeRemoteDensity, scaledBaseFontSize,
  type RemoteOrientation,
} from './remote-grid'
import { tr, STR, type Lang } from './strings'
// #141 身份-显示分离（承 #137 ADR-0006 §1）：范围身份/用户词身份/存量读侧适配都在 label-identity.ts 一处。
import {
  SCOPE_ALL, SCOPE_PRESET, SCOPE_CUSTOM, isExcludedLabel,
  scopeSelection, selectionActive, toggleScope, toggleWord, wordActive, isNoFilter, type Selection,
  displayLabelString, displayWord,
} from './label-identity'
import { resolveLocale, subscribeLocale } from './locale'
import { setSmartInput } from './smart-draft'
export function getReact(): any {
  if (typeof require === 'function') { try { return require('react') } catch (e) { /* ignore */ } }
  if (typeof globalThis !== 'undefined' && (globalThis as any).React) return (globalThis as any).React
  return null
}

/** #194：主题插件可能把两层宿主色都设为半透明。用随宿主 color-scheme 变化的
 * Canvas 打底，主题色照常覆盖在上面，避免下方的会话文字透进浮层。 */
export function panelBackground(color = 'var(--dsw-alias-bg-layer-1, var(--dsw-specific-menu, Canvas))') {
  return { backgroundColor: 'Canvas', backgroundImage: `linear-gradient(${color}, ${color})` }
}

/**
 * 插件标志（灯泡）单一定义 —— 模板浏览头行（本文件两条分支）与配置页头行（settings-links.ts）共用。
 * 放在 template-browser.ts 而不是新开模块：本仓每个回归脚本都自己列一遍要转译的客户端模块，
 * 往 template-browser.ts 这条被普遍加载的路径上新增 import 边会让既有脚本全部找不到模块；
 * 导出比新模块代价小，且保住「标志只有一份定义」。改标志只改这里。
 */
export function PromptMark(props: { size?: number }): any {
  const react = getReact()
  if (!react) return null
  const h = react.createElement
  const s = (props && props.size) || 15
  return h('svg', {
    width: s, height: s, viewBox: '0 0 24 24', fill: 'none',
    stroke: 'var(--dsw-specific-accent,#f0a45c)', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round',
    'aria-hidden': 'true', style: { flex: 'none' },
  }, [
    h('path', { key: 'a', d: 'M15 14c.2-1 .7-1.7 1.5-2.5C17.5 10.6 18 9.3 18 8a6 6 0 1 0-12 0c0 1.3.5 2.6 1.5 3.5.8.8 1.3 1.5 1.5 2.5' }),
    h('path', { key: 'b', d: 'M9 18h6' }),
    h('path', { key: 'c', d: 'M10 22h4' }),
    h('path', { key: 'd', d: 'M18.5 2.5l.8 1.7 1.7.8-1.7.8-.8 1.7-.8-1.7-1.7-.8 1.7-.8z' }),
  ])
}

/**
 * #165 屏蔽图标（眼睛）：底栏「展示/屏蔽预制模板」与设置页行首图标共用这一份几何（#179 追加设置行用法）。
 * 睁眼=accent 橙（当前屏蔽中，点它展示）、闭眼斜线=dim 灰（当前展示中，点它藏起）。
 */
export function PresetEyeIcon(props: { open: boolean; size?: number }): any {
  const react = getReact()
  if (!react) return null
  const h = react.createElement
  const s = (props && props.size) || 14
  const color = props && props.open ? 'var(--dsw-specific-accent,#f0a45c)' : 'var(--dsw-alias-label-tertiary)'
  const kids = (props && props.open)
    ? [
      h('path', { key: 'o', d: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z' }),
      h('circle', { key: 'p', cx: 12, cy: 12, r: 3 }),
    ]
    : [
      h('path', { key: 'o1', d: 'M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94' }),
      h('path', { key: 'o2', d: 'M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19' }),
      h('path', { key: 'o3', d: 'M14.12 14.12a3 3 0 1 1-4.24-4.24' }),
      h('line', { key: 'o4', x1: 1, y1: 1, x2: 23, y2: 23 }),
    ]
  return h('svg', {
    width: s, height: s, viewBox: '0 0 24 24', fill: 'none', stroke: color,
    strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round',
    'aria-hidden': 'true', style: { flex: 'none', display: 'block' },
  }, kids)
}

/**
 * #179 触发方式图标（鼠标指针）：底栏「点击触发/悬浮触发」钮与设置页「触发方式」行首共用这一份几何。
 * 仅点击触发（click 模式）时走 accent 橙（状态可见），悬浮触发时为 dim 灰。
 */
export function TriggerPointerIcon(props: { clickOnly: boolean; size?: number }): any {
  const react = getReact()
  if (!react) return null
  const h = react.createElement
  const s = (props && props.size) || 14
  const color = props && props.clickOnly ? 'var(--dsw-specific-accent,#f0a45c)' : 'var(--dsw-alias-label-tertiary)'
  return h('svg', {
    width: s, height: s, viewBox: '0 0 24 24', fill: 'none', stroke: color,
    strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round',
    'aria-hidden': 'true', style: { flex: 'none', display: 'block' },
  }, [
    h('path', { key: 'p', d: 'M3 3l7.07 16.97 2.51-7.39 7.39-2.51L3 3z' }),
    h('path', { key: 'q', d: 'M13 13l6 6' }),
  ])
}

/**
 * 底栏动作式幽灵胶囊（#165 屏蔽钮 / #179 触发方式钮同款外形）：按钮永不整块发黄，状态只走图标双色；
 * hover/active/focus 反馈由 `BAR_UI_CSS` 统一注入（内联表达不了伪类）。
 */
const GHOST_PILL_STYLE: any = {
  display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 12px', borderRadius: 8,
  border: '1px solid var(--dsw-alias-border-l1)', background: 'transparent',
  color: 'var(--dsw-alias-label-tertiary)', cursor: 'pointer',
  fontFamily: 'var(--dsw-font-family)', fontSize: '0.85em', whiteSpace: 'nowrap', flex: 'none',
}

/**
 * #179 触发方式状态按钮（底栏与设置页共用）：幽灵胶囊 + 指针图标 + 状态式文案。
 * - 按钮正文 = 当前状态（悬浮中「当前：悬浮触发」，点击中「当前：点击触发」），一眼看出当前在哪档；
 * - title/aria = 状态 + 去向（「当前：…，点击切换为…」），读屏与悬停都能确认点后去哪；
 * - aria-pressed=true 表示「当前=仅点击触发」（读屏与静态/渲染门禁都认这一位）；
 * - 点它 = 切到另一种触发方式（内存先行 + notifyStore 自动回刷底栏/设置页两处）；
 * - data-dsh-prompt-trigger 供门禁/测试定位；data-dsh-prompt-chrome 让设置入口的排己逻辑继续生效。
 * 注意：文案由调用方传入的 lang 决定（与父面同一份 lang 状态），本组件不自己订阅语言。
 */
export function TriggerModeButton(props: { hover: boolean; lang: Lang }): any {
  const react = getReact()
  if (!react) return null
  const h = react.createElement
  const hover = props.hover !== false
  // chrome 钩子值必须是 STR key（#141 口径：钩子值 = 该节点的文案键）——这里随状态二选一（状态式新键）。
  const labelKey = hover ? 'triggerNowHover' : 'triggerNowClick'
  const titleKey = hover ? 'triggerTitleHover' : 'triggerTitleClick'
  const label = tr(props.lang, STR[labelKey])
  const title = tr(props.lang, STR[titleKey])
  return h('button', {
    type: 'button',
    style: { ...GHOST_PILL_STYLE },
    'data-dsh-prompt-trigger': '1',
    // #190 契约钩子：触发方式的机器可读值（hover/click）。aria-pressed 的 true 语义是
    // 「仅点击模式已选中」，与直觉反向，真机用例不再解析 aria，直接读这个值。
    'data-dsh-prompt-trigger-mode': hover ? 'hover' : 'click',
    'data-dsh-prompt-chrome': labelKey,
    'aria-pressed': hover ? 'false' : 'true',
    title,
    'aria-label': title,
    onMouseDown: keepComposerFocus,
    onClick: () => { try { saveHoverTrigger(!hover) } catch (e) { /* ignore */ } },
  }, TriggerPointerIcon({ clickOnly: !hover }), ' ' + label)
}

// #70 P6a（2026-09-15）：云整行单选互斥（推翻 P5a 双维 AND；STAGE_TABS/tabs/tabNodes/tabState/CUSTOM_TAG/scope/cloud 双态全清，无死代码）。
// #141（地图 #134 + ADR-0006 §1）：范围钮是**铬**，必须可翻 —— #70 那句「Literal 中文不走 i18n（禁区）」
// 由本票推翻：范围钮文案走词表（tabAll / scopePreset / tabCustom），选中态走具名 CanonicalKey
// （label-identity.ts 的 Selection）；被排除在翻译之外的只有**用户词**与预制正文。
// 顶部唯一行：[全部][预制][自定义]+行动词云，所有 pill 同属一个选中态，互斥单选（不存在自定义和其他 label 同时选中）。
// 选中态 Selection|null（null=无选择=不过滤，'all' 归一为 null 不保留显式值——见 TemplateBrowser 内注释）；
// 行动词是**用户词身份**（原文即身份，永不翻译）——两条轴带 kind 区分，别名归一不会误伤用户词。
// 词源方案 A（调查报告 §5 步骤 1）：
// allKnownLabels()（预制 23 词 + 在用自定义词，去重保序）去掉非行动词，剩下即云。
// 去留表（以预制 23 词为基准，去 7 留 16；自定义在用词全部“留”，追加排在预制行动词之后）：
//   去（7）：思考框架/学习/工程/执行（4 领域）+ 执行前/执行中/执行后（3 阶段）；
//            另去哨兵 '自定义'（空标签回落词；旧自定义页签 id 已删，语义由范围钮继承）与 'all'（非标签）；
//   留（16，按预制首次出现序）：拆解/检验/归因/决策/理解/路线/概念/考验/审查/测试/重构/解读/启动/固化/记录/复盘；
//   自定义新词：只要不在“去”集合即留（allKnownLabels 已含在用自定义词，开箱即用；
//            若自定义词恰与领域/阶段同名则仍被去——此时该词走搜索可达，云不收录，维度纯净优先）。
// 排序：预制行动词固定首现序（不随用量抖动）+ 自定义词追加；换行 flexWrap（见 cloudRowStyle）。
// 去留表本体收敛到 label-identity.ts（EXCLUDED_LABEL_WORDS + 身份视图 EXCLUDED_LABEL_KEYS），与远程标签域同一份，
// 不再两处各抄一遍；比对用**存量拼写**——'全部'/'预制' 是合法用户词，归一即连坐出局（#141：过滤语义逐字不动）。
function actionCloudLabels(): string[] {
  return allKnownLabels().filter((l) => !isExcludedLabel(l))
}
// #70 P6a 选中态：null=无选择（不过滤）/ scope 'preset'=仅内置 / scope 'custom'=仅自建 /
// 用户词=matchLabel 单选包含（跨内置自建）。按 builtin 布尔过滤（不是标签），继承旧 tab=自定义短路语义
// （旧：tab===CUSTOM_TAG → !x.builtin）；三态身份（SCOPE_ALL/PRESET/CUSTOM）具名于 label-identity.ts。

export interface BrowserProps {
  compact: boolean
  inputActions?: any
  useInput?: any
  /**
   * #77：可折叠（只对 `compact: false` 生效，且必须显式传 true）。
   * 收起态只渲染头行 —— chips 过滤行 / 搜索框 / 模板行**整个不渲染**，设置页高度不再被
   * 24 条预制 + 自定义行撑开；点头行展开。不传 = 今天的行为一字不动（既有挂载点与回归脚本都是这样）。
   */
  collapsible?: boolean
}

interface ModalState {
  kind: 'add' | 'edit' | 'del'
  t?: PromptTemplate
}

/** #61 真根因（宿主源码实证：dsh-client-ui-conversation 包）。
 * 1) 会话输入框是 Lexical contenteditable div，根本没有 textarea —— 旧的 textarea 扫描全瞎；
 * 2) useInput 是裸 selector hook（renderer 的 bindSnapshotSelector 产物：裸函数，
 *    无 getState/getSnapshot/subscribe），只能在组件 render 内调用，事件回调里根本读不到 store。
 * 两条路全瞎 ⇒ setDraft(模板正文) 整框覆盖（宿主 setDraft 语义即全文替换、光标置尾）。
 * 真修复只信两样活的东西：
 * - H（hook 草稿）：render 内合法订阅到的已提交草稿，引用 chip 的存储形精确；
 * - D（DOM 活读）：点击瞬间 contenteditable 的 innerText 级文本 + getSelection 活光标，
 *   含 IME 组词中尚未提交的文字。
 * 合并铁律：看得见的不丢 —— D 非空即信 D（唯二例外：读不到 D 信 H；H 含引用 chip 时信 H 保编码）。 */
const CHIP_RE = /[\uE100-\uE11D\uFFFC]/

/** render 内订阅到的已提交草稿（面板打开期间由 DraftTap 保持新鲜；设置页无桥，不写）。 */
let tapDraft = ''
let tapSeen = false

/** render 内订阅输入桥。只能在 render 里调 useInput(selector)：它是裸 hook，
 * 事件回调/ effect 里调即抛（这就是 Q3 删掉的分支死因）。调用点只此一处。 */
export function DraftTap(props: { useInput: any }): any {
  const react = getReact()
  if (!react) return null
  let ok = false
  let d: any = ''
  try {
    d = props.useInput((s: any) => (s && s.draft) || '')
    ok = true
  } catch (e) { /* 桥异常时保留上次好值，绝不因订阅失败丢草稿 */ }
  const useIso = (react as any).useLayoutEffect || react.useEffect
  useIso(() => { if (ok) { tapDraft = typeof d === 'string' ? d : ''; tapSeen = true } })
  return null
}

/** 用户最后摸过的输入元（作曲家 editable 或 textarea，#61 前版只记后者故全瞎）。 */
let lastFocusEl: any = null
let focusTrackArmed = false
let armedDoc: any = null
/** #76：挂输入区事件监听（focusin 记最后摸过的框、selectionchange 采落点）。
 *  插件启动即调用一次 —— 采样必须早于用户打字。 */
export function armInputFocusTrack(): void {
  try {
    const doc: any = typeof document !== 'undefined' ? document : null
    if (focusTrackArmed && armedDoc === doc) return
    focusTrackArmed = true
    armedDoc = doc
    if (doc && typeof doc.addEventListener === 'function') {
      doc.addEventListener('focusin', (e: any) => {
        try {
          const t = e && e.target
          if (!t || !t.tagName) return
          try {
            if (t.closest && (t.closest('[data-dsh-prompt-modal]') || t.closest('[data-dsh-prompt-modal-root]'))) return
          } catch (err) { /* ignore */ }
          if (t.tagName === 'TEXTAREA') { lastFocusEl = t; return }
          try {
            if (t.getAttribute && t.getAttribute('contenteditable') === 'true' &&
              t.closest && t.closest('[data-composer-card]')) lastFocusEl = t
          } catch (err) { /* ignore */ }
          sampleCaret() // 焦点刚回到作曲家（键盘操作、点回输入框）也补一次采样，别只等 selectionchange
        } catch (err) { /* ignore */ }
      }, true)
      // #76：作曲家持有焦点时，用户每一次移动光标（打字、方向键、鼠标点）都会触发
      // selectionchange —— 在那里留下"编辑时的最后落点"。点击面板行时作曲家多半已失焦，
      // 失焦后的活选择可能被浏览器归一化到块边界（真机实证：落点跑到上一行末尾）。
      doc.addEventListener('selectionchange', () => { sampleCaret() })
    }
    sampleCaret() // 挂上就先采一次：面板悬停时用户早已打完字，别等下一次 selectionchange
  } catch (err) { /* ignore */ }
}

/** 编辑期落点采样：#76 的落点权威之一（另一个是"作曲家持焦点时的活读"）。 */
interface CaretSample { root: any; text: string; caret: number }
let caretSample: CaretSample | null = null

/** 作曲家是否持有焦点（根自身或根内元素是 activeElement）。 */
function composerFocused(root: any): boolean {
  try {
    if (typeof document === 'undefined' || !root) return false
    const ae: any = (document as any).activeElement
    if (!ae) return false
    if (ae === root) return true
    try { return !!(root.contains && root.contains(ae)) } catch (e) { return false }
  } catch (e) { return false }
}

/** 采样一次落点。只在作曲家持有焦点时写 —— 失焦后选择可能已被归一化，
 *  那种值不是"用户意图"，不能覆盖编辑期的采样。
 *  先做 O(1) 预检再查 DOM：selectionchange 是全页级的，页面里任何输入框动光标都会触发，
 *  热点路径上不能每次都去 querySelectorAll。 */
function sampleCaret(): void {
  try {
    if (typeof document === 'undefined') return
    const ae: any = (document as any).activeElement
    if (!ae) return
    let editable = false
    try { editable = ae.isContentEditable === true } catch (e) { editable = false }
    if (!editable) {
      try { editable = !!(ae.getAttribute && ae.getAttribute('contenteditable') === 'true') } catch (e) { editable = false }
    }
    if (!editable) return
    for (const r of composerRoots()) {
      if (!composerFocused(r)) continue // 同一套"根自身或根内元素持有焦点"判定，不另写一遍
      const read = readEditable(r)
      caretSample = { root: r, text: read.text, caret: read.caret }
      return
    }
  } catch (e) { /* ignore */ }
}

/** 作曲家可编辑根：宿主 Lexical 编辑器绑定的 contenteditable（自家弹窗已排除）。 */
function composerRoots(): any[] {
  try {
    if (typeof document === 'undefined' || !(document as any).querySelectorAll) return []
    const out: any[] = []
    const push = (el: any) => {
      try {
        if (el.closest && (el.closest('[data-dsh-prompt-modal]') || el.closest('[data-dsh-prompt-modal-root]'))) return
      } catch (e) { /* ignore */ }
      if (out.indexOf(el) < 0) out.push(el)
    }
    try {
      const scoped = document.querySelectorAll('[data-composer-card] [contenteditable="true"]')
      for (let i = 0; i < scoped.length; i++) push(scoped[i])
    } catch (e) { /* ignore */ }
    if (out.length === 0) {
      try {
        const all = document.querySelectorAll('[contenteditable="true"]')
        for (let i = 0; i < all.length; i++) push(all[i])
      } catch (e) { /* ignore */ }
    }
    return out
  } catch (e) { return [] }
}

const BLOCK_TAGS: Record<string, 1> = {
  P: 1, DIV: 1, LI: 1, UL: 1, OL: 1, H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1,
  BLOCKQUOTE: 1, PRE: 1, SECTION: 1, ARTICLE: 1, HEADER: 1, FOOTER: 1,
}

/** 把 caret（from 里的下标）映射到 to 里的同义位置。
 *  两份草稿的可见字符完全一致（调用方已保证），差异只在换行 —— 落点靠两件事定位：
 *  1) 光标前有多少个可见字符（唯一的锚点）；
 *  2) 光标相对换行的侧向：紧跟着一个可见字符 ⇒ 落点属于"那一行"，目标处整段跨过换行，
 *     别停在空行上；否则（光标后面是换行/文末）⇒ 只按左侧已有的换行数跨，保住"行尾"语义。
 *  from === to 时是恒等映射。 */
function mapCaret(from: string, caret: number, to: string): number {
  const end = Math.max(0, Math.min(caret, from.length))
  let visible = 0
  let newlinesBefore = 0
  for (let i = 0; i < end; i++) {
    if (from.charCodeAt(i) === 10) newlinesBefore++
    else { visible++; newlinesBefore = 0 }
  }
  const beforeVisible = end < from.length && from.charCodeAt(end) !== 10
  let j = 0
  let seen = 0
  while (j < to.length && seen < visible) {
    if (to.charCodeAt(j) === 10) j++
    else { seen++; j++ }
  }
  let run = 0
  while (j + run < to.length && to.charCodeAt(j + run) === 10) run++
  const cross = beforeVisible ? run : Math.min(newlinesBefore, run)
  return Math.max(0, Math.min(j + cross, to.length))
}

/** 抑制解除后补关窗判定（纯函数，可单测；真 bug 修复的决策位）。
 * 背景：抑制期间（弹窗开/搜索聚焦与组词/远程搜索态）`schedulePanelClose` 直接丢弃、不排计时；
 * 若弹窗在指针已离场后关闭，此后永再无 mouseleave → 面板永久开着。补排仅当四者齐备：
 * 紧凑浮层（hover 语义面）、无其他抑制理由、指针有 hover 能力、指针已不在入口键/浮层内。
 * 键盘（指针在内 → 不排）、触屏（无 hover 能力 → 不排）、仍在输入（有其他抑制理由 → 不排）
 * 一律沿旧行为；误判的最坏情况也只是“没修”，修不坏。 */
export function shouldCompensateClose(opts: { compact: boolean; otherSuppressed: boolean; hoverCapable: boolean; entryHovered: boolean; rootHovered: boolean }): boolean {
  if (!opts.compact) return false
  if (opts.otherSuppressed) return false
  if (!opts.hoverCapable) return false
  return !opts.entryHovered && !opts.rootHovered
}

/** 读一个元素是否处于 :hover（只读探测；任何异常一律按“不在”处理，由调用方决定 fail-safe 方向）。 */
function matchesHover(el: any): boolean {
  try { return !!(el && typeof el.matches === 'function' && el.matches(':hover')) } catch (e) { return false }
}
/** 读一个可编辑根的纯文本与活光标（同一套块映射，文本与光标同源，绝不错位）。
 * 文本≈宿主 clipboardText（段落↔\n，空段落即空行）；光标=当前 selection 锚点，无选择即末尾。
 * 尾部换行：末空块多计出的那一个先去掉；剩下的只截光标之后的 —— 光标落在尾部空行里即用户所敲，
 * 无框内有效选择时沿旧行为全截（防编辑器装饰空块污染）。
 * 元素锚点按宿主自己的规则解：offset 是该元素子节点下标 —— 越过末子节点 → 元素末尾，
 * 否则 → 该子节点的起点（#76；旧实现"取首个 run 的起或末"会把块边界的落点翻到上一行）。 */
function readEditable(root: any): { text: string; caret: number } {
  let text = ''
  try {
    const runs: Array<{ node: any; start: number; len: number }> = []
    const bounds = new Map<any, { start: number; end: number }>()   // 元素节点 → 其内容区间
    const childStart = new Map<any, number>()                       // 元素节点 → 内容起点（含分隔后）
    const kids: any[] = (root && root.childNodes) ? Array.prototype.slice.call(root.childNodes) : []
    const pushRun = (s: string, node: any) => {
      if (!s) return
      runs.push({ node, start: text.length, len: s.length })
      text += s
    }
    const elementKids = (el: any): any[] => {
      try { return el && el.childNodes ? Array.prototype.slice.call(el.childNodes) : [] } catch (e) { return [] }
    }
    const hasEl = kids.some((k: any) => k && k.nodeType === 1)
    if (!hasEl) {
      pushRun(root.textContent || '', null)
    } else {
      // #76：递归走完整棵子树 —— 旧代码只看直接子节点的 BR/块边界，
      // 段落内的软换行（BR）与嵌套块的边界全被吞，读数直接聚成一段。
      // 规则：块前分隔；BR 与空块强制占一行（空段落即空行，连续换行不折叠）；
      // 文本与光标仍同源（runs 记文本节点、bounds 记元素区间、childStart 记子节点起点，
      // 全部在同一次遍历里落账），末尾残留的分隔截掉。
      const sep = () => {
        if (text.length === 0) return
        if (text.charCodeAt(text.length - 1) !== 10) text += '\n'
      }
      const forceBreak = () => {
        if (text.length === 0) return
        text += '\n'
      }
      /** 走一个元素节点：记 bounds 与 childStart，再递归其子节点。 */
      const walkElement = (el: any) => {
        const tag = String((el && el.tagName) || '').toUpperCase()
        const ch = elementKids(el)
        if (BLOCK_TAGS[tag] === 1) {
          sep()
          const start = text.length
          childStart.set(el, start)
          for (const c of ch) walkNode(c)
          bounds.set(el, { start, end: text.length })
          if (text.length === start) forceBreak() // 空块仍占一行（空行保留）
        } else {
          if (ch.length === 0) {
            try { pushRun(el.textContent || '', el) } catch (e) { /* ignore */ }
          } else {
            childStart.set(el, text.length)
            for (const c of ch) walkNode(c)
          }
        }
      }
      const walkNode = (k: any) => {
        if (!k) return
        if (k.nodeType === 3) { childStart.set(k, text.length); pushRun(k.nodeValue || '', k); return }
        if (k.nodeType !== 1) return
        if (String(k.tagName || '').toUpperCase() === 'BR') { childStart.set(k, text.length); forceBreak(); return }
        walkElement(k)
      }
      for (const c of kids) walkNode(c)
      bounds.set(root, { start: 0, end: text.length })
      // 终端多计修正：末子节点是空块元素时，它的那一份 forceBreak 落在光标行终结符之后
      // （N 个块 = N 行 = N-1 个换行，走完会多出一个）—— 去掉恰好一个。
      // 真机形态：xxx + 两次换行 = [P xxx][P 空][P 空·光标]，走完是 3 个 \n，真值 2 个。
      // 单块内尾 BR（如 [单行<BR>]）不算：那是软换行的真换行，由下面的光标门控裁定去留。
      try {
        const lastKid: any = kids.length > 0 ? kids[kids.length - 1] : null
        const lastTag = String((lastKid && lastKid.tagName) || '').toUpperCase()
        if (lastKid && lastKid.nodeType === 1 && BLOCK_TAGS[lastTag] === 1 &&
          String(lastKid.textContent || '') === '') {
          text = text.replace(/\n$/, '')
        }
      } catch (e) { /* ignore */ }
    }
    // 光标先按未截断文本算（尾部空行注入修：两行尾部空行曾被吞、prompt 与末字粘连）：
    // 尾部换行只截光标之后的 —— 光标落在尾部空行里，那些空行是用户敲的；框内无有效选择时沿旧行为全截。
    let caret = text.length
    let selInside = false
    try {
      const g: any = typeof window !== 'undefined' ? window : (globalThis as any)
      const sel = g && typeof g.getSelection === 'function' ? g.getSelection() : null
      const an = sel && sel.rangeCount > 0 ? sel.anchorNode : null
      if (an && root.contains) {
        let inside = false
        try { inside = root.contains(an) } catch (e) { /* ignore */ }
        if (inside) {
          const ao = (sel && typeof sel.anchorOffset === 'number') ? sel.anchorOffset : 0
          const hit = anchorToOffset(an, ao)
          if (typeof hit === 'number' && hit >= 0) { caret = hit; selInside = true }
        }
      }
      // 锚点 → 文本偏移：文本节点直接查 run；元素节点按子节点下标（宿主同款规则）
      function anchorToOffset(an: any, ao: number): number {
        if (an && an.nodeType === 3) {
          for (const r of runs) if (r.node === an) return r.start + Math.max(0, Math.min(ao, r.len))
          return -1
        }
        const b = bounds.get(an)
        if (b) {
          const ch = elementKids(an)
          if (ao >= ch.length) return b.end
          const cs = childStart.get(ch[ao])
          if (typeof cs === 'number' && cs >= 0) return cs
          return b.end
        }
        // 兜底（非本次遍历命中的元素）：包住的首个 run
        for (const r of runs) {
          if (r.node === an) return ao > 0 ? r.start + r.len : r.start
        }
        for (const r of runs) {
          try { if (an && an.contains && an.contains(r.node)) return ao > 0 ? r.start + r.len : r.start } catch (e) { /* ignore */ }
        }
        return -1
      }
    } catch (e) { /* ignore */ }
    // 尾部截断门控（见本函数头注释）：有框内有效选择 ⇒ 只截光标之后的；否则全截（旧行为）。
    if (selInside) text = text.slice(0, caret) + text.slice(caret).replace(/\n+$/, '')
    else text = text.replace(/\n+$/, '')
    return { text, caret: Math.max(0, Math.min(caret, text.length)) }
  } catch (e) { return { text: '', caret: 0 } }
}

/** 选当前作曲家根：焦点命中的 > 用户最后摸过的 > 首个非空 > 首个。 */
function pickEditable(): any | null {
  const roots = composerRoots()
  if (roots.length === 0) return null
  try {
    if (typeof document !== 'undefined' && document) {
      const ae = (document as any).activeElement as any
      if (ae && roots.indexOf(ae) >= 0) return ae
    }
  } catch (e) { /* ignore */ }
  try {
    if (lastFocusEl && roots.indexOf(lastFocusEl) >= 0) return lastFocusEl
  } catch (e) { /* ignore */ }
  try {
    for (const r of roots) {
      try { if (readEditable(r).text) return r } catch (e) { /* ignore */ }
    }
  } catch (e) { /* ignore */ }
  return roots[0]
}

/** 把焦点送到指定的作曲家根（#180：插入前与尾部兜底共用；根必须还是当前该用的那个）。 */
function focusComposerRoot(el: any): void {
  if (el && typeof el.focus === 'function') {
    try { el.focus({ preventScroll: true }) } catch (e2) { try { (el as any).focus() } catch (e3) { /* ignore */ } }
  }
}

/** 把焦点送回作曲家（宿主 input.left 自家按钮同款 keepFocus 语义）。 */
function focusComposer(): void {
  try {
    if (typeof document === 'undefined') return
    focusComposerRoot(pickEditable())
  } catch (e) { /* ignore */ }
}

/** 保焦（行/入口 mousedown）：只拦焦点转移，click 照常；焦点已在面板内（搜索框）
 * 或编辑器内时绝不抢焦点 —— 抢了会 blur 搜索框，#34 的 hover 抑制一松面板就误关。 */
export function keepComposerFocus(e: any): void {
  // #76：mousedown 是"用户落点"的最后一个可信时刻（还没失焦）——先采一次再谈保焦
  sampleCaret()
  try { if (e && typeof e.preventDefault === 'function') e.preventDefault() } catch (err) { /* ignore */ }
  try {
    if (typeof document === 'undefined') return
    const ae = (document as any).activeElement as any
    if (ae && ae.closest && typeof ae.closest === 'function') {
      try {
        if (ae.closest('[data-dsh-prompt-panel-root]') || ae.closest('[data-dsh-prompt-modal-root]') ||
          ae.closest('[data-dsh-prompt-modal]')) return
      } catch (err) { /* ignore */ }
    }
    if (ae && ae.getAttribute && typeof ae.getAttribute === 'function') {
      try { if (ae.getAttribute('contenteditable') === 'true') return } catch (err) { /* ignore */ }
    }
    if (ae && ae.tagName === 'TEXTAREA') return
    focusComposer()
  } catch (err) { /* ignore */ }
}

/** 决议当前草稿与插入点（#61 真修复 + #76 落点与换行保真）。
 *  H=宿主模型草稿（render 内订阅，宿主自己的 clipboard 投影），D=点击瞬间的 DOM 活读。
 *  文本：#76 —— 可见字符一致、只有换行形态有别时，信 H。理由在宿主源码里：setDraft 按 \n
 *  切段、段间补一个 \n，模型才是行结构的真值；DOM 只是渲染表象（空块、装饰器、末尾 BR
 *  都可能凭空多出或吞掉换行）。真机日志实证过 H 与 D 长度分歧（D 少 1–9 字符）。
 *  落点：作曲家持焦点 → 活读（看得见的）；已失焦 → 编辑期采样（selectionchange 留下）；
 *  都没有 → 活读兜底。真机实证失焦后选择会被归一化到上一行末尾，字就插错了行。
 *  #180：root 一并带回 —— 插入前要恢复焦点时，必须对准"决议这份草稿时读的那个根"。 */
function resolveDraft(): { text: string; caret: number; caretSrc: string; root: any } {
  const norm = (s: string) => (s || '').replace(/\r\n?/g, '\n')
  const H = norm(tapDraft)
  const root = pickEditable()
  if (root) {
    let d = ''
    let live = -1
    try {
      const r = readEditable(root)
      d = norm(r.text)
      live = Math.max(0, Math.min(r.caret, d.length))
    } catch (e) { /* ignore */ }
    let caret = live
    // 作曲家持焦点 → 活读可信（用户看得见光标在那）；已失焦 → 活读只算"未经确认"（浏览器
    // 可能已把选择归一化到块边界），诊断上单独记 live-blur，好让真机日志能一眼分开。
    let caretSrc = composerFocused(root) ? 'live' : 'live-blur'
    if (live < 0) { caret = d.length; caretSrc = 'end' }
    // 采样只对"同一个作曲家根"有意义：换了会话/换了输入根，旧采样就是别人的落点。
    if (!composerFocused(root) && caretSample && caretSample.root === root) {
      const st = norm(caretSample.text)
      // 失焦后活读的尾部空行可能被选择归一化连带吞掉：采样是聚焦期经光标确认的读数，
      // 若它仅比当前活读多出尾部换行 ⇒ 把尾部补回来（尾部空行注入修）。
      // d 为空不补（真空/删空后，采样的旧尾部不得复活）。
      if (d.length > 0 && st.length > d.length && st.startsWith(d) && /^\n*$/.test(st.slice(d.length))) {
        d = st
      }
      caret = mapCaret(st, caretSample.caret, d || st)
      caretSrc = 'sample'
    }
    if (!d) {
      // DOM 读空：编辑器空着（或未渲染）—— H 有就信 H，没有就是真空
      // 落点被顶到 H 末尾，来源如实记 'end'（别让诊断字段说谎）
      if (H) return { text: H, caret: H.length, caretSrc: 'end', root }
      return { text: '', caret: 0, caretSrc, root }
    }
    if (!H) return { text: d, caret, caretSrc, root }
    if (H === d) return { text: H, caret, caretSrc, root }
    // 引用 chip：DOM 显示形≠存储形，信桥保编码（光标只能回末尾，无 chip 读写 API）。
    if (CHIP_RE.test(H)) return { text: H, caret: H.length, caretSrc: 'end', root }
    // #76 换行权威：可见字符一模一样、只有换行形态不同 → 信宿主模型 H，
    // 落点按"换行前/换行后"逐位对齐映射过去（见 mapCaret），不乱改行号。
    // 例外（尾部空行注入修）：光标停在 D 的尾部换行区里且 D 尾部比 H 长 ⇒ 取 H 的行结构 + D 的尾部；
    // 光标在文中 ⇒ 沿旧行为信 H（桥的尾部换行保留，T-H 锁定）。
    if (H.replace(/\n/g, '') === d.replace(/\n/g, '')) {
      const dTail = ((/(\n*)$/.exec(d) || [])[1]) || ''
      const hTail = ((/(\n*)$/.exec(H) || [])[1]) || ''
      let text = H
      if (dTail.length > 0 && caret >= d.length - dTail.length && dTail.length !== hTail.length) {
        text = H.slice(0, H.length - hTail.length) + dTail
      }
      return { text, caret: mapCaret(d, caret, text), caretSrc, root }
    }
    // 其余一切分歧（组词中/桥滞后/跨会话残留）：信看得见的，绝不丢字。
    return { text: d, caret, caretSrc, root }
  }
  if (H) return { text: H, caret: H.length, caretSrc: 'end', root }
  // 末路：史前 textarea 形态兼容（弹窗输入已排除）。
  try {
    if (typeof document !== 'undefined' && (document as any).querySelectorAll) {
      const tas = (document as any).querySelectorAll('textarea')
      for (let i = 0; i < tas.length; i++) {
        const ta = tas[i] as any
        try {
          if (ta.closest && (ta.closest('[data-dsh-prompt-modal]') || ta.closest('[data-dsh-prompt-modal-root]'))) continue
        } catch (e) { /* ignore */ }
        const v = ta.value || ''
        if (v) {
          let p = v.length
          try { if (typeof ta.selectionStart === 'number' && ta.selectionStart > 0) p = ta.selectionStart } catch (e) { /* ignore */ }
          return { text: v, caret: p, caretSrc: 'legacy', root }
        }
      }
    }
  } catch (e) { /* ignore */ }
  return { text: '', caret: 0, caretSrc: 'none', root }
}

/** 上一次决议的落点诊断（只记数字与来源枚举，不记正文）：供 pick.insert 落盘。
 *  模块级暂存是刻意的诊断槽（同文件 tapDraft / lastFocusEl 同款）—— insertBody 的返回值
 *  被既有调用点与回归当作"插入前草稿长度"用，不能改签名去顺带回传这份诊断。 */
let lastInsertProbe: { caret: number; caretSrc: string; draftLines: number } = { caret: 0, caretSrc: 'none', draftLines: 0 }

/** #178 R2 / #181：一次插入的宿主侧计划 —— 先算出最终整篇文本（永远字符正确），再决定怎么交给宿主。
 *  #181 第一性原理：宿主公开的写草稿原语只有两条，undo 分组语义完全不同 ——
 *  · setDraft 是「整框 seed」，宿主用 history-merge 标签把它并进上一条历史记录（不是独立可撤销步）；
 *  · insertText 是 paste 记录，独立成一条 undo。用户意图写入必须走后者，否则「插入」会和插入前的
 *    输入焊成同一条撤销记录（#181：第二次撤销连插入前的草稿一起吞掉）。所以：
 *  1) 正文无光标标记：单次 insertText(正文, 折叠光标) —— 一次可撤销编辑，undo 回到插入前草稿，
 *     光标落在插入文本之后（#181 显式接受的契约变更）。宿主缺 action / 光标非折叠 / 坐标对不上 /
 *     草稿含引用 chip / insertText 返回 false 或抛错 ⇒ 降级 setDraft(最终文本)、mode=degraded，
 *     光标置尾（旧行为、文本永远正确）；正常成功路径的 mode 保持 plain（不把正常记成降级）。
 *  2) 有 {{cursor}}：两笔纯 paste 编辑 —— insertText(含一个标记的全文, 折叠光标) →
 *     captureInsertion() 取新 draftRev → insertText('', { draftRev, start: markerAt, end: markerAt + 标记长 }) 删标记。
 *     Lexical 删除文本后光标塌缩在删除区间起点 ⇒ 光标精确落在标记位、标记不留痕；
 *     两笔都是 paste 记录 ⇒ undo 第一下先撤「删标记」（标记回到正文），第二下撤整段插入、回插入前草稿。
 *  3) 任何一环不可用（旧宿主缺 action / insertText 返回 false / 抛错 / 坐标不一致 / 草稿含引用 chip）：
 *     降级为「剥标记 + 整框 setDraft」，光标置尾；文本永远正确、绝不留标记。
 *  「先算后写」：text 是最终整篇草稿文本，draftChars 仍是插入前的草稿长度（pick.insert 契约不变）。
 *  #180：这里是「宿主写入」的唯一收口（面板 onPick 与智能卡 smartInsert 都从这里过），所以在
 *  第一次宿主编辑之前把焦点送回作曲家根 —— 失焦时宿主的两次编辑只改模型选择、不写 DOM 选择
 *  （skip-dom-selection），而事后再 focus 会让浏览器把 caret 放回文档开头、Lexical 随即同步成 0。
 *  root 由调用方传入「决议草稿时读的那个根」；不传则就地 pickEditable()（智能卡路径没有独立决议）。
 *  顺序（#180 × #181 的交叉点，别对调）：canEdit 时**先在失焦态**读一次 captureInsertion（落点一致性
 *  守卫要用"聚焦前"的模型选择，focus() 会把浏览器 caret 归零、模型选择跟着变 0），然后才 focus，
 *  再写。若聚焦前就读不到一致落点（失焦太久、模型选择已丢，只剩编辑期采样），有标记路径退回
 *  #178 v1 的整框落位，但先用一笔瞬时 paste 编辑把历史边界顶开（#181 修法 B）—— 保住 #180 的
 *  「光标落标记位」，同时 setDraft 不会并进用户输入那条记录，undo 仍能分两步回退。 */
export function applyInsert(inputActions: any, draft: string, caret: number, body: string, root?: any): { draftChars: number; mode: 'plain' | 'span' | 'degraded'; marker: boolean; text: string } {
  const src = draft == null ? '' : String(draft)
  const pos = Math.max(0, Math.min(Number.isFinite(caret) ? caret : src.length, src.length))
  const parsed = stripCursorMarkers(body)
  const finalText = src.slice(0, pos) + parsed.text + src.slice(pos)
  const result = { draftChars: src.length, mode: 'plain' as 'plain' | 'span' | 'degraded', marker: parsed.caret !== null, text: finalText }
  if (!inputActions || typeof inputActions.setDraft !== 'function') return result
  // canEdit：宿主是否公开了「一次可撤销编辑」的原语，且当前草稿里没有引用 chip（chip 的坐标读写不可靠）。
  const canEdit = typeof inputActions.captureInsertion === 'function' && typeof inputActions.insertText === 'function' && !CHIP_RE.test(src)
  // 落点一致性守卫：captureInsertion 给的折叠光标必须正好是本次决议的落点（detect 坐标）。
  // 对不上就拒绝编辑原语 —— 宁可光标置尾，也不把正文插到错位置（#180 的教训）。
  const captureAt = (): number | null => {
    const cap = inputActions.captureInsertion()
    if (!cap) return null
    const rev = typeof cap.draftRev === 'number' ? cap.draftRev : null
    if (rev === null || cap.start !== pos || cap.end !== pos) return null
    return rev
  }
  // 两个约束同时成立，顺序因此固定：
  // · #181：第一笔的落点区间必须在写之前读到 —— 失焦时模型选择还在，聚焦后浏览器会把 caret 归零（#180 的现象），
  //   所以 captureInsertion 先读、且只读；
  // · #180：首笔宿主编辑之前把焦点送回同一个作曲家根 —— 失焦时编辑只改模型选择、不写 DOM 选择，
  //   事后再 focus 会让浏览器把 caret 放回文档开头；已聚焦不重复抢焦。
  let cap1: number | null = null
  if (canEdit) {
    try { cap1 = captureAt() } catch (e) { cap1 = null }
  }
  const focusRoot = root || pickEditable()
  const wasFocused = focusRoot ? composerFocused(focusRoot) : false
  if (focusRoot && !wasFocused) focusComposerRoot(focusRoot)
  if (parsed.caret === null) {
    // 无标记：单笔可撤销编辑；undo 一步回到插入前草稿（#181 主修）。
    if (cap1 !== null) {
      try {
        if (inputActions.insertText(parsed.text, { draftRev: cap1, start: pos, end: pos }) === true) return result
      } catch (e) { /* 降级：文本正确性优先 */ }
    }
    inputActions.setDraft(finalText)
    result.mode = 'degraded'
    return result
  }
  // 有标记：两笔可撤销编辑，光标精确落标记位，undo 分两步回退（#178 语义保持）。
  const markerAt = pos + parsed.caret
  // 失焦且模型选择已丢（#180 的真机场景：焦点在别处、选择只剩编辑期采样）⇒ captureAt 的 detect 坐标对不上，
  // 不能拿它定位（#178 的教训：坐标不可信就不插）。这里退回 #178 v1 的「整框写入 + 删标记」落位 ——
  // 但先做一笔瞬时 paste 编辑把历史边界顶开（#181-B），否则 setDraft 的 history-merge 会把插入并进
  // 用户输入那条记录，第二次撤销仍会吞掉插入前的草稿。
  if (cap1 === null && canEdit && focusRoot && !wasFocused) {
    try {
      const capF = inputActions.captureInsertion()
      const revF = capF && typeof capF.draftRev === 'number' ? capF.draftRev : null
      if (revF !== null && inputActions.insertText('x', { draftRev: revF, start: 0, end: 0 }) === true) {
        const withMarker = src.slice(0, pos) + parsed.text.slice(0, parsed.caret) + CURSOR_MARKER + parsed.text.slice(parsed.caret) + src.slice(pos)
        inputActions.setDraft(withMarker)
        const cap2 = inputActions.captureInsertion()
        const rev2 = cap2 && typeof cap2.draftRev === 'number' ? cap2.draftRev : null
        if (rev2 !== null && inputActions.insertText('', { draftRev: rev2, start: markerAt, end: markerAt + CURSOR_MARKER.length }) === true) {
          result.mode = 'span'
          return result
        }
      }
    } catch (e) { /* 降级：文本正确性优先 */ }
  }
  if (cap1 !== null) {
    // 第一笔只插「正文 + 标记」这一段（不含草稿前后缀）：insertText 替换的是落点区间，插整篇会重复草稿。
    const markerBody = parsed.text.slice(0, parsed.caret) + CURSOR_MARKER + parsed.text.slice(parsed.caret)
    try {
      if (inputActions.insertText(markerBody, { draftRev: cap1, start: pos, end: pos }) === true) {
        const cap2 = inputActions.captureInsertion()
        const rev2 = cap2 && typeof cap2.draftRev === 'number' ? cap2.draftRev : null
        if (rev2 !== null && inputActions.insertText('', { draftRev: rev2, start: markerAt, end: markerAt + CURSOR_MARKER.length }) === true) {
          result.mode = 'span'
          return result
        }
      }
    } catch (e) { /* 降级：文本正确性优先 */ }
  }
  inputActions.setDraft(finalText)
  result.mode = 'degraded'
  return result
}

/** 插入正文到当前草稿（光标处优先，否则末尾；不覆盖；自动聚焦）。返回插入前的草稿长度，供调用点记日志。
 * #178 R2：宿主写入收口在 applyInsert —— 无标记时单编辑、光标尾（与旧版逐字节一致）；有标记时两编辑落位。
 * useInput 只为兼容旧签名保留：真正的桥订阅在 render 内的 DraftTap，事件回调里不再碰它（Q3）。 */
export function insertBody(useInput: any, inputActions: any, body: string): number {
  void useInput
  armInputFocusTrack()
  const r = resolveDraft()
  const draft = r.text
  const pos = Math.max(0, Math.min(r.caret, draft.length))
  lastInsertProbe = { caret: pos, caretSrc: r.caretSrc, draftLines: draft.length === 0 ? 0 : draft.split('\n').length }
  // #180：失焦插入的根因（宿主未聚焦时编辑只改模型选择、事后再 focus 让浏览器把 caret 放回 0）
  // 与修法统一收口在 applyInsert —— 那里在首次宿主编辑前把焦点送回 r.root；能先读到一致落点就走
  // 两笔 paste，读不到（模型选择已丢）就顶开历史边界后整框落位。智能卡 smartInsert 同样经过
  // applyInsert，自然一起修好。尾部 setTimeout 仍保留作兜底（已聚焦时不重复抢焦）。
  if (inputActions && typeof inputActions.setDraft === 'function') applyInsert(inputActions, draft, pos, body, r.root)
  setTimeout(() => {
    try { focusComposer() } catch (e) { /* ignore */ }
  }, 0)
  return draft.length
}

/** 点击模板：插入 + 用量 +1 + 面板关闭（并记一条插入事件：只记种类与散列，不记模板名与正文）。
 * #61：无写入能力（设置页纯管理面不传输入桥）时直接返回 —— 不插入、不涨用量、不记事件。
 * #76：多记落点与落点来源（纯数字与枚举），真机再报错位时能一眼看出是活读、采样还是兜底。 */
export function onPick(t: PromptTemplate, useInput: any, inputActions: any): void {
  if (!inputActions || typeof inputActions.setDraft !== 'function') return
  pickProbe(useInput, inputActions)
  const draftChars = insertBody(useInput, inputActions, t.body)
  logEvent('pick.insert', {
    source: 'panel',
    templateKind: t.builtin ? 'preset' : 'custom',
    idHash: t.id,
    draftChars,
    caret: lastInsertProbe.caret,
    caretSrc: lastInsertProbe.caretSrc,
    draftLines: lastInsertProbe.draftLines,
  })
  bumpUsage(t.id)
  setPanelOpen(false)
}

/** 模板浏览（面板 / 设置页共用） */
// ── 顶层 z 标尺（#21 T4 内决）：选择类 UI 高于一切普通 UI ──
// PANEL_Z=9999：compact 选择浮层（沿用 #16 已验证值，高于左右侧面板/设置抽屉/智能卡 400//prompt 菜单）。
// MODAL_Z=11000：新增/编辑/删除确认弹窗遮罩（portaled 到 body，高于 PANEL_Z + 抽屉 + 智能卡）。
// 智能卡 dot/card 保持 400（smart-card.ts，普通 UI，低于选择类）。宿主关键层（toast/报错）高于此标尺，不覆盖。
export const PANEL_Z = 9999
export const MODAL_Z = 11000
// ── 弹窗组件（模块级稳定类型：内联函数组件会在父组件每次重渲染时被整体卸载重建 → 输入内容丢失）──
const modalMaskStyle: any = { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: MODAL_Z }
const modalCardStyle: any = { width: 460, background: 'var(--dsw-alias-bg-layer-1, var(--dsw-specific-menu))', backgroundColor: 'var(--dsw-alias-bg-layer-1, var(--dsw-specific-menu))', border: '1px solid var(--dsw-alias-border-inverted)', borderRadius: 12, padding: 16, display: 'flex', flexDirection: 'column', gap: 10, fontFamily: 'var(--dsw-font-family)', color: 'var(--dsw-alias-label-primary)' }
const modalFieldStyle: any = { width: '100%', background: 'var(--dsw-alias-bg-layer-3)', border: '1px solid var(--dsw-alias-border-l1)', color: 'var(--dsw-alias-label-primary)', borderRadius: 8, padding: '8px 10px', fontFamily: 'var(--dsw-font-family)', fontSize: '0.96em', outline: 'none', boxSizing: 'border-box' }
const modalBtnsStyle: any = { display: 'flex', justifyContent: 'flex-end', gap: 8 }
const modalBtn = (primary?: boolean, danger?: boolean): any => ({ padding: '6px 14px', borderRadius: 8, border: primary ? 0 : '1px solid var(--dsw-alias-border-l1)', background: primary ? 'var(--dsw-specific-accent,#f0a45c)' : 'var(--dsw-alias-bg-layer-3)', color: primary ? '#1a1a1e' : (danger ? 'var(--dsw-specific-danger,#e06c75)' : 'var(--dsw-alias-label-primary)'), cursor: 'pointer', fontFamily: 'var(--dsw-font-family)', fontSize: '0.96em' })

// ── #158 颜色标签（地图 #151）：名字染色钩子 + 取色控件 ────────────────────────
/**
 * 染色钩子属性（唯一真相）：名字节点**只在确实有颜色时**带它 —— 「不选颜色不描边」因此由属性有无
 * 天然表达，不需要第二条 CSS 分支。描边样式段在 index.ts 启动时注入（那边写了为什么注入点不在本文件：
 * template-browser.ts:47-52 记着「往本文件加 import 边会让既有回归脚本全部找不到模块」的代价）。
 */
export const INK_TINT_ATTR = 'data-dsh-prompt-tint'
/**
 * 染色描边的 CSS（与钩子属性同一处、唯一真相）：八向 1px `text-shadow`，颜色取宿主正文令牌
 * `--dsw-alias-label-primary`（浅色 #0f1115 / 深色 #f9fafb）⇒ 一条规则白拿「深色主题白描边、
 * 浅色主题黑描边」，零分支、零写死颜色，第三方用 ctx.theme 覆盖令牌时自动跟随（研究 152 §3）。
 * 为什么八向而不是四向：四向留对角缺口（实心环只有 36–59%）；为什么不用 -webkit-text-stroke：
 * 外露环只有半像素、DPR 1.25 时实心环掉 77%，且不带 paint-order 会把字心填色吃光（同 §1）。
 * 只命中带钩子属性的名字 —— 未选颜色的模板不加该属性，「不选颜色不描边」不需要第二条规则。
 * 注入在 index.ts 启动时做一次（那边写了为什么注入点不在本文件）。
 */
export const INK_TINT_CSS = (function (): string {
  const ink = 'var(--dsw-alias-label-primary)'
  const offsets: number[][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]
  const ring = offsets.map((o) => o[0] + 'px ' + o[1] + 'px 0 ' + ink).join(',')
  return '[' + INK_TINT_ATTR + ']{text-shadow:' + ring + ';}'
})()
/**
 * 取色浮层的交互反馈 CSS（真机反馈：色块、十六进制框、描边开关点上去没感觉）。
 * 为什么是样式段而不是内联样式：`:hover/:active/:focus` 内联表达不了。
 * 为什么走 filter / box-shadow / transform 而不是背景变色：这些控件的底色与边框多半是内联写死的
 * （内联优先级高于任何选择器）⇒ 只用内联没占用的三个通道；十六进制框内联写了 `outline:'none'`，
 * 所以它的聚焦环也用 box-shadow 而不是 outline。
 * 注入点在 index.ts 启动时（与染色样式同一套归属缝，`data-plugin='dsh-prompt'`，幂等可回收）。
 */
export const INK_UI_CSS = (function (): string {
  const cell = '[data-dsh-prompt-ink-cell]'
  const btn = '[data-dsh-prompt-ink-default],[data-dsh-prompt-ink-field-btn],[data-dsh-prompt-ink-done],[data-dsh-prompt-ink-close]'
  const field = '[data-dsh-prompt-ink-hex]'
  const row = '[data-dsh-prompt-ink-outline-row]'
  const ring = '2px solid var(--dsw-alias-label-primary)'
  return [
    cell + ',' + btn + ',' + field + ',' + row + '{transition:filter .12s ease,box-shadow .12s ease,transform .06s ease;}',
    // 悬停环一律用中性令牌、只有「选中 / 聚焦」才用 label-primary —— 否则悬停一个未选中的格子
    // 看起来就是已选中（色块选中态是 2px label-primary 边框，两者同形会让人误判当前颜色）。
    cell + ':hover{filter:brightness(1.18);box-shadow:0 0 0 2px var(--dsw-alias-border-l2);}',
    cell + ':active{transform:scale(.9);}',
    btn + ':hover{filter:brightness(1.15);}',
    btn + ':active{transform:translateY(1px);}',
    row + ':hover{box-shadow:0 0 0 2px var(--dsw-alias-border-l2);}',
    field + ':hover{box-shadow:0 0 0 1px var(--dsw-alias-border-l2);}',
    field + ':focus{box-shadow:0 0 0 2px var(--dsw-alias-label-primary);}',
    // 焦点环要挂在**真能聚焦**的东西上：色块 / 按钮 / 十六进制框 / 描边开关的 checkbox。
    // （描边行本身是 <label>，不可聚焦 ⇒ 写 row:focus-visible 永远不会亮，Tab 到 checkbox 时没反馈。）
    cell + ':focus-visible,' + btn + ':focus-visible,' + '[data-dsh-prompt-ink-outline]:focus-visible{outline:' + ring + ';outline-offset:2px;}',
    // 鼠标粘滞杀（真机报障：默认/完成/× 的环常亮）：mousedown 默认行为就是聚焦按钮 —— 焦点一留，
    // 环就亮到下一次焦点转移。源码侧用 onMouseDown 拦默认聚焦（见 noStickyFocus，click 照常、键盘全程不走
    // mousedown）；这条是第二道闸 —— 万一某处 UA/宿主以 :focus（非 visible）画环，鼠标焦点也永不着色。
    // 键盘 Tab 照常走上一条 :focus-visible，无障碍不受影响。
    btn + ':focus:not(:focus-visible){outline:none;box-shadow:none;}',
    '[data-dsh-prompt-ink-outline]{accent-color:var(--dsw-alias-label-primary);cursor:pointer;}',
  ].join('')
})()

/**
 * 小列表的交互反馈 CSS（#165 需求 1/3：关闭显眼 hover + 全控件悬浮反馈）。
 * 与 INK_UI_CSS 同理：`:hover/:active/:focus` 内联表达不了，走注入；只用 filter / box-shadow /
 * transform 三通道（底色与边框多半内联写死，内联优先级高于任何选择器）。
 * 语义（用户 10-16 拍板，原型 v3 定稿）：悬浮=中性环（border-l2）+ 提亮；焦点=accent 橙环；
 * 关闭 hover=危险底；按钮永不整块发黄（屏蔽钮幽灵态，状态只走眼睛图标开合+双色）。
 * 注入点在 index.ts（与染色/取色同一套归属缝，另一条私有标记，互不覆盖）。
 */
export const BAR_UI_CSS = (function (): string {
  const barBtn = '[data-dsh-prompt-bar] button'
  const cloudBtn = '[data-dsh-prompt-cloud] button'
  const act = '[data-dsh-prompt-act] button'
  const pin = '[data-dsh-prompt-pin]'
  const hide = '[data-dsh-prompt-hide]'
  // #179 触发方式钮（底栏 + 设置页共用）与设置页那枚屏蔽勾选框的悬浮反馈位。
  const trig = '[data-dsh-prompt-trigger]'
  const hideToggle = '[data-dsh-prompt-hide-toggle]'
  // #182：远程模式总闸勾选框（同一颗 Check，同根因：钩子曾被组件丢掉）。
  const remoteToggle = '[data-dsh-prompt-remote-toggle]'
  const search = '[data-dsh-prompt-search]'
  const rBtn = '[data-dsh-prompt-remote-add],[data-dsh-prompt-remote-search],[data-dsh-prompt-remote-prev],[data-dsh-prompt-remote-next],[data-dsh-prompt-remote-close]'
  const focusRing = '2px solid var(--dsw-specific-accent)'
  const hoverRing = '0 0 0 2px var(--dsw-alias-border-l2)'
  return [
    barBtn + ',' + cloudBtn + ',' + act + ',' + pin + ',' + hide + ',' + trig + ',' + rBtn + '{transition:filter .12s ease,box-shadow .12s ease,transform .06s ease;}',
    barBtn + ':hover,' + cloudBtn + ':hover,' + act + ':hover,' + pin + ':hover,' + hide + ':hover,' + trig + ':hover,' + rBtn + ':hover{filter:brightness(1.25);box-shadow:' + hoverRing + ';}',
    barBtn + ':active,' + cloudBtn + ':active,' + act + ':active,' + hide + ':active,' + trig + ':active,' + rBtn + ':active{transform:translateY(1px);}',
    pin + ':active{transform:scale(.9);}',
    // 焦点环挂在真能聚焦的东西上（全是原生 button/input），悬浮灰、焦点橙，双通道可分。
    barBtn + ':focus-visible,' + cloudBtn + ':focus-visible,' + act + ':focus-visible,' + pin + ':focus-visible,' + hide + ':focus-visible,' + trig + ':focus-visible,' + rBtn + ':focus-visible{outline:' + focusRing + ';outline-offset:2px;}',
    // #179 设置面板两枚控件悬浮反馈显式化（用户口径：选中的那个悬浮时要看得见）——
    // 勾选框是原生控件没有 hover 态，补 accent 外环 + 提亮；勾选态再强一档。
    hideToggle + '{transition:box-shadow .12s ease,filter .12s ease;border-radius:4px;}',
    hideToggle + ':hover{box-shadow:0 0 0 3px rgba(240,164,92,.3);filter:brightness(1.12);}',
    hideToggle + ':checked:hover{box-shadow:0 0 0 3px rgba(240,164,92,.55);}',
    hideToggle + ':focus-visible{outline:' + focusRing + ';outline-offset:2px;}',
    // #182：远程总闸勾选框同根因（Check 曾丢 data-* 钩子），一并补同款反馈；
    // 规则值与「屏蔽预制模板」那枚保持一致（选择器分开写，便于按票核对）。
    remoteToggle + '{transition:box-shadow .12s ease,filter .12s ease;border-radius:4px;}',
    remoteToggle + ':hover{box-shadow:0 0 0 3px rgba(240,164,92,.3);filter:brightness(1.12);}',
    remoteToggle + ':checked:hover{box-shadow:0 0 0 3px rgba(240,164,92,.55);}',
    remoteToggle + ':focus-visible{outline:' + focusRing + ';outline-offset:2px;}',
    // 触发方式钮选中态（aria-pressed=true=仅点击触发）悬浮时加一圈 accent 环，选中的状态看得见。
    trig + '[aria-pressed="true"]:hover{box-shadow:0 0 0 2px rgba(240,164,92,.55);}',
    // 关闭：平时描边框（内联 border，比原来无框显眼但几何不动）；
    // hover 走原型 v3 DELTA-1（浅红 tint 底 + 危险字 + 2px tint 环，!important 盖过内联透明底/次级字）。
    '[data-dsh-prompt-close]:hover,[data-dsh-prompt-remote-close]:hover{background:rgba(224,108,117,.16)!important;color:var(--dsw-specific-danger)!important;box-shadow:0 0 0 2px rgba(224,108,117,.35);}',
    '[data-dsh-prompt-close]:focus-visible,[data-dsh-prompt-remote-close]:focus-visible{outline:2px solid var(--dsw-specific-danger);outline-offset:2px;}',
    // 搜索框内联写了 outline:none，聚焦环走 box-shadow（抄 INK 十六进制框先例）。
    search + ':hover{box-shadow:0 0 0 1px var(--dsw-alias-border-l2);}',
    search + ':focus{box-shadow:0 0 0 2px var(--dsw-specific-accent);}',
    '[data-dsh-prompt-remote-search-input]:hover{box-shadow:0 0 0 1px var(--dsw-alias-border-l2);}',
    '[data-dsh-prompt-remote-search-input]:focus{box-shadow:0 0 0 2px var(--dsw-specific-accent);}',
  ].join('')
})()

/** 色块墙的候选网格：饱和度取样（只锁亮度，不锁死饱和度 —— 让饱和度也参与取样，才填得满带内的空间）。 */
const INK_SAT_SAMPLES = [1, 0.85, 0.7, 0.55, 0.4]
/** 亮度取样步长 3%：够密；每档色相最终只挑「墙面行数」那么多格（见 inkShadesOf）。 */
const INK_LIGHT_STEPS: number[] = (function (): number[] {
  const out: number[] = []
  for (let l = 8; l <= 92; l += 3) out.push(l)
  return out
})()
/** 墙面行数：每档色相最多露这么多格（同色相内按亮度均匀取样，深→浅）。 */
const INK_WALL_ROWS = 5
/** 没选过颜色时预览与初始色相停的档（蓝色系，与对照图一致）。 */
const INK_HUE_FALLBACK = 205
/** hex → [r,g,b]；非法/非六位回 null（颜色数学就地放本文件：本仓不为这点纯函数新开模块，#159 同结论）。 */
function hexToRgb(v: unknown): [number, number, number] | null {
  if (typeof v !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(v)) return null
  return [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16)]
}
function rgbToHex(r: number, g: number, b: number): string {
  const f = (n: number): string => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')
  return '#' + f(r) + f(g) + f(b)
}
function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hh = ((h % 360) + 360) % 360
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1))
  const m = l - c / 2
  let r = 0, g = 0, b = 0
  if (hh < 60) { r = c; g = x } else if (hh < 120) { r = x; g = c } else if (hh < 180) { g = c; b = x }
  else if (hh < 240) { g = x; b = c } else if (hh < 300) { r = x; b = c } else { r = c; b = x }
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255]
}
function rgbToHue(r: number, g: number, b: number): number {
  const R = r / 255, G = g / 255, B = b / 255
  const max = Math.max(R, G, B), min = Math.min(R, G, B), d = max - min
  if (d === 0) return INK_HUE_FALLBACK
  const h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4
  return (((h * 60) % 360) + 360) % 360
}
/** 控件侧带内判据：用 store 的 INK_PICK_L_*（比写入口的 INK_L_* 窄、留 3.2:1 余量），不另抄常量。 */
function inkShadePickable(hex: string): boolean {
  if (!hexToRgb(hex)) return false
  const L = relativeLuminance(hex)
  return typeof L === 'number' && L >= INK_PICK_L_MIN && L <= INK_PICK_L_MAX
}

/** 色块墙的横轴：12 档色相（每 30°）。 */
const INK_HUES = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330]
/**
 * 某色相下所有「看得清」的深浅：带外的直接不进墙 —— 而不是留在墙上灰掉。
 * 这是 #161 的要害：用户看到的每一个方块都是能点的颜色，不再需要理解「灰=看不清」。
 */
function inkShadesOf(hue: number): string[] {
  const seen: { [hex: string]: number } = {}
  const all: string[] = []
  INK_SAT_SAMPLES.forEach((s) => INK_LIGHT_STEPS.forEach((l) => {
    const hex = rgbToHex(...hslToRgb(hue, s, l / 100))
    if (seen[hex]) return
    seen[hex] = 1
    if (inkShadePickable(hex)) all.push(hex)
  }))
  all.sort((a, b) => (relativeLuminance(a) as number) - (relativeLuminance(b) as number))
  if (all.length <= INK_WALL_ROWS) return all
  const pick: string[] = []
  for (let i = 0; i < INK_WALL_ROWS; i++) pick.push(all[Math.round((i * (all.length - 1)) / (INK_WALL_ROWS - 1))])
  return pick.filter((v, i, arr) => arr.indexOf(v) === i)
}
/** 入口按钮的皮（与「悬浮式标签网格触发键」同一套宿主变量）。 */
const inkFieldBtnStyle: any = {
  display: 'flex', alignItems: 'center', gap: 8, width: '100%',
  marginTop: '0.5em', padding: '0.55em 0.75em', borderRadius: '0.6em',
  border: 'thin solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-3)',
  color: 'var(--dsw-alias-label-primary)', cursor: 'pointer',
  fontFamily: 'var(--dsw-font-family)', fontSize: '1em',
}
/**
 * 浮层「一行收口」里各控件的公共皮（#164 真机反馈：默认 / 十六进制 / 文字描边）：同高（`2.6em`，
 * 随宿主字号缩放，1 档 ≈ 33px）、同字号、同圆角。
 * 真机反馈「这一行控件高度不一致」的根因：默认键的选中态把边框从 1px 加粗到 2px（比未选中高 2px），
 * 十六进制框又整段套 modalFieldStyle（0.96em + 8px 内边距 + 8px 圆角）—— 三个控件各按自己的盒子算高。
 * 现在统一：1px 边框 + box-sizing:border-box + 同一高度口径，选中态改用 inset 环（不碰边框宽度）。
 * 高度用 em 不用 px：插件自家面字号会随远程档位放大（#160），写死 32px 时 0.9em 文字从 2 档起就
 * 溢出这个盒子（headless Chrome 实测：1 档 32/32/32 装得下；3 档文字 50.4px 塞进 32px 盒 ⇒ 溢出；
 * 5 档更甚）。2.6em ≈ 1 档 33px，档位放大时控件跟着长高，三控件仍等高（同字号/同行高/同内边距）、
 * 永不溢出 —— 见 research/palette-ui-163/_probe-variants.html 的 A/B/C 三方案实测表。
 */
const inkRowCtlStyle: any = {
  height: '2.6em', boxSizing: 'border-box', display: 'inline-flex', alignItems: 'center', gap: 6,
  padding: '0 0.7em', borderRadius: 6, border: '1px solid var(--dsw-alias-border-l1)',
  background: 'transparent', color: 'var(--dsw-alias-label-primary)',
  fontFamily: 'var(--dsw-font-family)', fontSize: '0.9em', lineHeight: 1, cursor: 'pointer',
}
/** 选中态：不碰边框宽度（会顶高整行），改用 1px inset 环。 */
const inkRowCtlOnStyle: any = {
  borderColor: 'var(--dsw-alias-label-primary)',
  boxShadow: 'inset 0 0 0 1px var(--dsw-alias-label-primary)',
}
/** 鼠标粘滞杀（取色浮层动作键共用）：mousedown 默认行为就是聚焦按钮 —— 焦点一留，
 * :focus-visible 的环就常亮到下一次焦点转移（真机报障：默认/完成/× 的环常亮）。
 * 拦掉它：click 照常触发（mousedown 的 preventDefault 不取消 click），键盘 Tab/Enter
 * 全程不受影响（键盘不走 mousedown，Tab 停留时的环仍是正确的焦点指示）。
 * :active 按压反馈不受影响（激活行为完整，位移动画照常）。 */
const noStickyFocus = (e: any): void => { try { if (e && e.preventDefault) e.preventDefault() } catch (err) { /* ignore */ } }
/** 浮层卡片的皮（同「悬浮标签网格」那张卡）。 */
const inkPopCardStyle: any = {
  width: 'min(470px, 92vw)', maxHeight: '80vh', overflowY: 'auto',
  background: 'var(--dsw-alias-bg-layer-1, var(--dsw-specific-menu))',
  backgroundColor: 'var(--dsw-alias-bg-layer-1, var(--dsw-specific-menu))',
  border: '1px solid var(--dsw-alias-border-inverted)', borderRadius: 12, padding: '0.9em',
  fontFamily: 'var(--dsw-font-family)', color: 'var(--dsw-alias-label-primary)',
  display: 'flex', flexDirection: 'column', gap: '0.7em',
}
/** 色块/预览用的小方块。 */
function inkSwatchStyle(hex: string, size: string): any {
  return {
    width: size, height: size, borderRadius: 5, boxSizing: 'border-box', flex: 'none',
    display: 'inline-block', background: hex || 'transparent',
    border: '1px solid var(--dsw-alias-border-l1)',
  }
}

/**
 * 取色控件（#161 改版，据用户真机反馈重做）：弹窗里只占**一行** —— 一个按钮（当前色块 + 当前值），
 * 点开浮层再选。浮层里的色块墙**每个格子都点得动**：横排 12 档色相，竖排该色相下亮度落在可读带内
 * （inkShadePickable，与写入口同口径）的深浅 —— 于是「灰格子」这种只有设计者看得懂的暗示彻底消失。
 * 浮层里还有一条真名预览（真名文本 + 该色 + INK_TINT_ATTR 描边钩子），选谁看谁。
 * 模块级稳定组件：写成 TemplateModal 里的内联组件会在父级每次重渲染时被卸载重建（与 #21 同因）。
 * 只管显示与选择：`value` 为 '' 即「默认」（不上色/跟随主题/无描边）；「这一项没动过」由调用方的 null
 * 表示（见 TemplateModal —— 那条是 ADR-0007「绝不改写存量」的实现位）。
 */
function InkPicker(props: any): any {
  const react = getReact()
  if (!react) return null
  const h = react.createElement
  const t = props.t
  const value: string = typeof props.value === 'string' ? props.value : ''
  // #162 描边开关：只有「选了颜色」才谈得上描边；组件只负责显示与回调，状态由调用方持有。
  const outlineOn = props.outline !== false
  const openState = react.useState(false)
  const open = openState[0]
  const setOpen = openState[1]
  const typedState = react.useState(value)
  const typed = typedState[0]
  const setTyped = typedState[1]
  const badState = react.useState(false)
  const bad = badState[0]
  const setBad = badState[1]
  const sample = String(props.name || '').trim() || t('colorPreviewSample')
  const pick = (hex: string): void => { setTyped(hex); setBad(false); props.onChange(hex) }
  const onHex = (raw: string): void => {
    setTyped(raw)
    const v = String(raw || '').trim()
    if (v === '') { setBad(false); return } // 空＝还没输完（要清除请点「默认」）
    if (hexToRgb(v) && inkShadePickable(v)) { setBad(false); props.onChange(v.toLowerCase()); return }
    // 只有「看着像输完了」才报错：逐字符输入时不该一路闪红
    setBad(v.replace('#', '').length >= 6)
  }
  const close = (): void => setOpen(false)
  return h('div', { key: 'ink', 'data-dsh-prompt-ink-field': '1' }, [
    h('button', {
      key: 'btn', type: 'button', style: inkFieldBtnStyle,
      'data-dsh-prompt-ink-field-btn': '1', 'aria-haspopup': 'true', 'aria-expanded': open ? 'true' : 'false',
      title: t('colorField'), onMouseDown: noStickyFocus, onClick: () => setOpen(!open),
    }, [
      h('span', { key: 'sw', 'data-dsh-prompt-ink-swatch': value || 'default', style: inkSwatchStyle(value, '1.15em') }),
      h('span', { key: 'l', style: { flex: '1 1 auto', textAlign: 'left' } }, t('colorField') + ' · ' + (value ? value : t('colorDefaultShort'))),
      h('span', { key: 'c', style: { color: 'var(--dsw-alias-label-tertiary)' } }, '▾'),
    ]),
    open ? h(ModalPortal, { key: 'pop' }, [
      h('div', {
        key: 'mask', 'data-dsh-prompt-ink-mask': '1',
        style: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: MODAL_Z },
        onClick: (e: any) => { if (e.target === e.currentTarget) close() },
      }, [
        h('div', { key: 'card', 'data-dsh-prompt-ink-pop': '1', style: inkPopCardStyle }, [
          h('div', { key: 'head', style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' } }, [
            h('span', { key: 't', style: { fontSize: '1em', fontWeight: 700 } }, '🎨 ' + t('colorField')),
            h('span', { key: 'b', style: { display: 'flex', gap: '0.5em' } }, [
              h('button', { key: 'done', type: 'button', 'data-dsh-prompt-ink-done': '1', style: modalBtn(true), onMouseDown: noStickyFocus, onClick: close }, t('colorDone')),
              h('button', { key: 'x', type: 'button', 'data-dsh-prompt-ink-close': '1', style: modalBtn(), onMouseDown: noStickyFocus, onClick: close }, '×'),
            ]),
          ]),
          // 预览：真名 + 真色 + 描边钩子（与四处渲染同一套属性，所见即所得）
          h('div', {
            key: 'pv', 'data-dsh-prompt-ink-preview': value || 'default',
            style: { display: 'flex', alignItems: 'baseline', gap: 8, padding: '0.5em 0.6em', borderRadius: 8, border: '1px solid var(--dsw-alias-border-l1)' },
          }, [
            h('span', { key: 'l', style: { fontSize: '0.85em', color: 'var(--dsw-alias-label-tertiary)', flex: 'none' } }, t('colorPreview')),
            h('span', {
              key: 'n',
              style: { fontSize: '1em', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', ...(value ? { color: value, paddingBlock: 2, marginBlock: -2, paddingInline: 2, marginInline: -2 } : {}) },
              ...(value && outlineOn ? { [INK_TINT_ATTR]: '' } : {}),
            }, sample),
          ]),
          // ① 色块墙：墙上只有「看得清」的颜色 ⇒ 每个格子都可点（零灰格子、零 disabled）
          h('div', { key: 'wall', 'data-dsh-prompt-ink-wall': '1', style: { display: 'flex', gap: 4, alignItems: 'flex-end', flexWrap: 'wrap' } },
            INK_HUES.map((hue) => h('div', {
              key: 'h' + hue, 'data-dsh-prompt-ink-hue-col': String(hue),
              style: { display: 'flex', flexDirection: 'column', gap: 4 },
            }, inkShadesOf(hue).map((hex) => {
              const on = value.toLowerCase() === hex
              return h('button', {
                key: hex, type: 'button', 'data-dsh-prompt-ink-cell': hex,
                'aria-pressed': on ? 'true' : 'false', title: hex, 'aria-label': hex,
                style: {
                  width: '1.5em', height: '1.15em', padding: 0, borderRadius: 5, cursor: 'pointer',
                  boxSizing: 'border-box', background: hex,
                  border: on ? '2px solid var(--dsw-alias-label-primary)' : '1px solid var(--dsw-alias-border-l1)',
                },
                onClick: () => pick(hex),
              })
            })))),
          // ② 一行收口：默认 + 十六进制 + 文字描边开关 + 带外提示（三者同高同行；真机口径：描边开关
          //    属于这一行，不该自己占一行。写入口不吸附、不改写存量 ⇒ 带外值必须明示而不是静默吞掉）
          h('div', { key: 'row', 'data-dsh-prompt-ink-row': '1', style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } }, [
            h('button', {
              key: 'default', type: 'button', 'data-dsh-prompt-ink-default': '1',
              'aria-pressed': value === '' ? 'true' : 'false', title: t('colorDefault'), 'aria-label': t('colorDefault'),
              style: { ...inkRowCtlStyle, flex: 'none', ...(value === '' ? inkRowCtlOnStyle : {}) },
              onMouseDown: noStickyFocus, onClick: () => pick(''),
            }, t('colorDefaultShort')),
            h('input', {
              key: 'in', type: 'text', value: typed, placeholder: t('colorHexPh'), 'aria-label': t('colorHexPh'),
              'data-dsh-prompt-ink-hex': '1',
              // 与同行两个控件共用一套皮（inkRowCtlStyle：高 32 / 0.9em / 6px 圆角 / 1px 边框）；
              // 只补它没有的两件事：输入框要有填充底、内联 outline:none（聚焦环交给 INK_UI_CSS 的
              // :focus 画）。不再整段套 modalFieldStyle —— 那套是 0.96em + 8/10 内边距，与同行控件
              // 不一致，套上还得把 height/padding/圆角/字号/行高逐条覆写回去（两层互相打架）。
              style: {
                ...inkRowCtlStyle, display: 'inline-block', cursor: 'text',
                width: 'auto', flex: '1 1 8em', minWidth: '6em',
                background: 'var(--dsw-alias-bg-layer-3)', outline: 'none',
              },
              onChange: (e: any) => onHex(e.target.value),
            }),
            // ③ 文字描边开关（#162）：只有选了颜色才出现 —— 没颜色就没有描边可言（用户口径），
            // 所以这里不摆一个点不动的灰控件，而是「选了色，开关才长出来」。默认开（＝今天的行为）。
            value ? h('label', {
              key: 'ol', 'data-dsh-prompt-ink-outline-row': '1',
              style: { ...inkRowCtlStyle, flex: 'none', userSelect: 'none' },
            }, [
              h('input', {
                key: 'cb', type: 'checkbox', checked: outlineOn, 'data-dsh-prompt-ink-outline': '1',
                style: { margin: 0, width: '1em', height: '1em', cursor: 'pointer' },
                onChange: (e: any) => { props.onOutline && props.onOutline(!!(e.target && e.target.checked)) },
              }),
              h('span', { key: 'l' }, t('colorOutline')),
            ]) : null,
            bad ? h('span', { key: 'warn', 'data-dsh-prompt-ink-warn': '1', style: { fontSize: '0.85em', color: 'var(--dsw-specific-danger,#e06c75)' } }, t('colorOutOfBand')) : null,
          ]),
        ]),
      ]),
    ]) : null,
  ])
}

/** 新建/编辑弹窗（模块级稳定组件，避免父级重渲染时被卸载重置） */
function TemplateModal(props: any): any {
  const react = getReact()
  if (!react) return null
  const h = react.createElement
  // #145：弹窗里的标签候选与标签选择格要按 UI 语言出显示形（预制词英译、用户词原样、写入身份仍是原文）。
  // 按次 resolveLocale() 取 live 语言（与 prompt-trigger.ts 同口径：语言切换由调用方重渲染带入，本组件不另挂订阅）。
  const lang = resolveLocale()
  // 新增弹窗跟大小（仅远程开时；父级重渲染即刷新，无需订阅）。
  const uiScale = remoteSizeScale(getRemotePrefs().enabled ? getRemotePrefs().size : 1)
  const cardStyleScaled: any = { ...modalCardStyle, fontSize: 'calc(1em * ' + uiScale + ')' }
  const editing = props.kind === 'edit' && !!props.tpl
  const s1 = react.useState(editing ? props.tpl.name : '')
  const name = s1[0]; const setName = s1[1]
  // #23：标签 chips（编辑时取现有标签串）+ 待添加输入框（回车并入 chips）
  const s2 = react.useState(editing ? templateLabels(props.tpl) : [] as string[])
  const labels = s2[0]; const setLabels = s2[1]
  const s2b = react.useState('')
  const labelInput = s2b[0]; const setLabelInput = s2b[1]
  const s3 = react.useState(editing ? props.tpl.body : '')
  const body = s3[0]; const setBody = s3[1]
  // #158 颜色三态：null＝这一项没动过（保存时传 undefined＝不改这一项，存量原样保留）、
  // ''＝用户点了「默认」（清除）、'<hex>'＝用户选了色。初值取读侧权威 inkColorOf：存量里带外的值
  // （如手改的 #ffffff）读侧本就是「未选颜色」，控件显示「默认」，但保存时**绝不**因此把它改写成
  // 「没有颜色」——ADR-0007 明令绝不改写用户数据（这也是本组件用三态而不是布尔的原因）。
  const s4 = react.useState(editing ? (inkColorOf(props.tpl) ?? null) : null)
  const ink = s4[0]; const setInk = s4[1]
  // #162 描边开关：没有三态问题（读侧已给出确定答案），初值＝有可读颜色时取 inkOutlineOf（存量缺键＝开），
  // 没有可读颜色（含带外值的存量）时一律「开」：开关此刻不渲染，但用户随后选一个合法颜色，它就以此初值
  // 长出来（#162 口径「选了颜色时默认开」）。照抄 inkOutlineOf 的 false 会让这类记录一选色就带出「关」。
  const s5 = react.useState(editing && inkColorOf(props.tpl) !== undefined ? inkOutlineOf(props.tpl) : true)
  const outline = s5[0]; const setOutline = s5[1]
  const errState = react.useState(null as string | null)
  const err = errState[0]; const setErr = errState[1]
  const commitInput = () => {
    const fresh = normalizeLabels(labelInput)
    if (fresh.length === 0) { setLabelInput(''); return }
    setLabels(normalizeLabels([...labels, ...fresh]))
    setLabelInput('')
  }
  const doOk = () => {
    // #178 R1：只削首尾空格/tab，保留首尾换行（旧 body.trim() 会把正文顶部的空行吃掉）。
    const nm = name.trim(), bd = trimBodyEdges(body)
    if (!nm) { setErr('nameRequired'); return }
    if (bd.length > MAX_BODY) { setErr('bodyTooLong'); return }
    // 输入框残留文本一并计入（不静默丢），统一走校验：违规阻断并行内提示
    const checked = validateLabels([...labels, ...normalizeLabels(labelInput)])
    if (!checked.ok) { setErr(checked.error); return }
    props.onOk && props.onOk({ name: nm, labels: checked.labels, body: bd, color: ink === null ? undefined : ink, outline: outline ? true : false })
  }
  const known = allKnownLabels()
  // 远程模式标签悬浮网格（2026-09-29 用户拍板）：常态只留一个触发键，点后浮出网格 overlay 选；
  // 不常驻占位。原生 datalist 远程下不用，非远程原样（零打扰）。
  const labelGridOn = getRemotePrefs().enabled
  const labelPickerState = react.useState(false)
  const labelPickerOpen = labelPickerState[0]
  const labelGridStyle: any = {
    display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(4.5em, 1fr))',
    gap: '0.5em', marginTop: '0.75em',
  }
  const labelCellStyle = (on: boolean): any => ({
    aspectRatio: '1 / 1', display: 'flex', alignItems: 'center', justifyContent: 'center',
    textAlign: 'center', padding: '0.25em', borderRadius: '0.6em', cursor: 'pointer',
    border: 'thin solid var(--dsw-alias-border-l1)', overflow: 'hidden',
    background: on ? 'var(--dsw-specific-accent,#f0a45c)' : 'transparent',
    color: on ? '#1a1a1e' : 'var(--dsw-alias-label-primary)',
    fontFamily: 'var(--dsw-font-family)', fontSize: '0.85em', fontWeight: on ? 700 : 500,
    lineHeight: 1.25, overflowWrap: 'break-word',
  })
  const toggleGridLabel = (w: string): void => {
    if (labels.indexOf(w) >= 0) setLabels(labels.filter((x: string) => x !== w))
    else setLabels(normalizeLabels([...labels, w]))
  }
  const chipStyle: any = { display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.85em', color: 'var(--dsw-alias-label-primary)', background: 'var(--dsw-alias-bg-layer-3)', border: '1px solid var(--dsw-alias-border-l2)', padding: '1px 4px 1px 9px', borderRadius: 999, whiteSpace: 'nowrap' }
  const chipXStyle: any = { border: 0, background: 'transparent', color: 'var(--dsw-alias-label-tertiary)', cursor: 'pointer', fontSize: '1em', lineHeight: 1, padding: '0 2px', fontFamily: 'var(--dsw-font-family)' }
  return h('div', { style: modalMaskStyle, 'data-dsh-prompt-modal': '', 'data-dsh-prompt-modal-kind': editing ? 'edit' : 'create', onClick: (e: any) => { if (e.target === e.currentTarget) props.onCancel() } }, [
    h('div', { style: { ...cardStyleScaled, width: labelGridOn ? 'min(1440px, 96vw)' : 'min(640px, 94vw)', maxHeight: labelGridOn ? '90vh' : '92vh', overflowY: 'auto' } }, [
      h('h3', { style: { fontSize: '1.08em', margin: 0 } }, editing ? props.t('editTitle') : props.t('addTitle')),
      h('input', { style: modalFieldStyle, placeholder: props.t('namePh'), value: name, onChange: (e: any) => setName(e.target.value) }),
      h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 6 } }, labels.map((l: string) =>
        h('span', { key: l, style: chipStyle }, [
          l,
          h('button', { style: chipXStyle, title: props.t('removeLabel'), onClick: () => setLabels(labels.filter((x: string) => x !== l)) }, '×'),
        ]),
      )),
      h('input', {
        style: modalFieldStyle, placeholder: props.t('labelsPh'), value: labelInput,
        onChange: (e: any) => setLabelInput(e.target.value),
        onKeyDown: (e: any) => { if (e.key === 'Enter') { e.preventDefault(); commitInput() } },
        list: labelGridOn ? undefined : 'dsh-prompt-labels',
      }),
      labelGridOn ? null : h('datalist', { id: 'dsh-prompt-labels' }, known.map((w: string) => h('option', { key: w, value: w, label: displayWord(w, lang) }))),
      // 悬浮式标签网格触发键：常态只占一行，点后浮出 overlay 网格多选（×/点外/完成关闭）。
      labelGridOn ? h('button', {
        key: 'label-picker', type: 'button',
        style: {
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%',
          marginTop: '0.5em', padding: '0.6em 0.75em', borderRadius: '0.6em',
          border: 'thin solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-3)',
          color: 'var(--dsw-alias-label-primary)', cursor: 'pointer',
          fontFamily: 'var(--dsw-font-family)', fontSize: '1em',
        },
        'data-dsh-prompt-label-picker': '1',
        'aria-haspopup': 'true', 'aria-expanded': labelPickerOpen ? 'true' : 'false',
        onClick: () => labelPickerState[1](true),
      }, [
        h('span', { key: 't' }, '🏷 ' + props.t('labelPicker') + (labels.length > 0 ? ' · ' + labels.length : '')),
        h('span', { key: 'c', style: { color: 'var(--dsw-alias-label-tertiary)' } }, '▾'),
      ]) : null,
      labelGridOn && labelPickerOpen ? h(ModalPortal, { key: 'label-grid-overlay' }, [
        h('div', {
          key: 'label-grid-mask',
          style: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: MODAL_Z },
          'data-dsh-prompt-label-grid-mask': '1',
          onClick: (e: any) => { if (e.target === e.currentTarget) labelPickerState[1](false) },
        }, [
          h('div', {
            key: 'label-grid-card',
            style: {
              width: 'min(520px, 92vw)', maxHeight: '80vh', overflowY: 'auto',
              background: 'var(--dsw-alias-bg-layer-1, var(--dsw-specific-menu))',
              backgroundColor: 'var(--dsw-alias-bg-layer-1, var(--dsw-specific-menu))',
              border: '1px solid var(--dsw-alias-border-inverted)', borderRadius: 12, padding: '0.9em',
              fontFamily: 'var(--dsw-font-family)', color: 'var(--dsw-alias-label-primary)',
            },
          }, [
            h('div', { key: 'head', style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5em' } }, [
              h('span', { key: 't', style: { fontSize: '1em', fontWeight: 700 } }, '🏷 ' + props.t('labelPicker')),
              h('span', { key: 'btns', style: { display: 'flex', gap: '0.5em' } }, [
                h('button', { key: 'done', type: 'button', style: modalBtn(true), onClick: () => labelPickerState[1](false) }, props.t('labelDone')),
                h('button', { key: 'x', type: 'button', style: modalBtn(), onClick: () => labelPickerState[1](false) }, '×'),
              ]),
            ]),
            h('div', { key: 'grid', style: labelGridStyle, 'data-dsh-prompt-label-grid': '1' }, known.map((w: string) => {
              const on = labels.indexOf(w) >= 0
              return h('button', {
                key: w, type: 'button', style: labelCellStyle(on),
                // #145：格子显示预制词英译（用户词原样），点选写入的身份仍是原文 w —— 显示位与身份位分离。
                'data-dsh-prompt-label-cell': '1', 'aria-pressed': on ? 'true' : 'false', title: displayWord(w, lang),
                onClick: () => toggleGridLabel(w),
              }, displayWord(w, lang))
            })),
          ]),
        ]),
      ]) : null,
      h('div', { style: { fontSize: '0.85em', color: 'var(--dsw-alias-label-tertiary)' } }, props.t('labelsHint')),
      // #161：取色入口收成一行按钮（点开才是浮层色块墙，见 InkPicker 注释）。value 取 `ink || ''`：null 与 ''
      // 都显示「默认」，两者只在**保存时**分道（null → 不改这一项；'' → 清除），这层差别不上屏。
      h(InkPicker, { key: 'ink-picker', t: props.t, value: ink || '', name, outline: outline, onOutline: (v: boolean) => setOutline(v), onChange: (v: string) => setInk(v) }),
      h('textarea', { style: { ...modalFieldStyle, height: labelGridOn ? 400 : 200, resize: 'vertical' }, placeholder: props.t('bodyPh'), value: body, onChange: (e: any) => setBody(e.target.value) }),
      // #178：换行保留与 {{cursor}} 的存法提示（同一段灰字，正文框正下方）。
      h('div', { style: { fontSize: '0.85em', color: 'var(--dsw-alias-label-tertiary)' } }, props.t('bodyHint')),
      err ? h('div', { style: { fontSize: '0.92em', color: 'var(--dsw-specific-danger,#e06c75)' } }, props.t(err as keyof typeof STR)) : null,
      h('div', { style: modalBtnsStyle }, [
        h('button', { style: modalBtn(), onClick: props.onCancel }, props.t('cancel')),
        h('button', { style: modalBtn(true), onClick: doOk }, editing ? props.t('save') : props.t('addOk')),
      ]),
    ]),
  ])
}

/** 删除确认弹窗（同样模块级稳定组件） */
function ConfirmDelete(props: any): any {
  const react = getReact()
  if (!react) return null
  const h = react.createElement
  // 删除确认跟大小（仅远程开时；关=正常尺寸）。
  const uiScale = remoteSizeScale(getRemotePrefs().enabled ? getRemotePrefs().size : 1)
  const cardStyleScaled: any = { ...modalCardStyle, fontSize: 'calc(1em * ' + uiScale + ')' }
  return h('div', { style: modalMaskStyle, 'data-dsh-prompt-modal': '', 'data-dsh-prompt-modal-kind': 'delete-confirm', onClick: (e: any) => { if (e.target === e.currentTarget) props.onCancel() } }, [
    h('div', { style: cardStyleScaled }, [
      h('h3', { style: { fontSize: '1.08em', margin: 0 } }, props.t('delTitle')),
      h('div', { style: { fontSize: '0.96em', color: 'var(--dsw-alias-label-tertiary)' } }, [props.t('delMsg'), h('span', { 'data-dsh-prompt-chrome': 'nameQuote' }, props.t('nameQuote').replace('{name}', props.tpl.name)), props.t('delUnrecover')]),
      h('div', { style: modalBtnsStyle }, [
        h('button', { style: modalBtn(), onClick: props.onCancel }, props.t('cancel')),
        h('button', { style: modalBtn(false, true), onClick: props.onOk }, props.t('delOk')),
      ]),
    ]),
  ])
}

export function getReactDom(): any {
  if (typeof require === 'function') { try { return require('react-dom') } catch (e) { /* ignore */ } }
  if (typeof globalThis !== 'undefined' && (globalThis as any).ReactDOM) return (globalThis as any).ReactDOM
  return null
}

/**
 * 顶层 Portal 底座（#21）：把 children 挂到 document.body，逃离宿主 slot 的祖先层叠上下文，
 * 使 z 在全局生效而非相对祖先生效。React 事件仍冒泡给 React 祖先（portal 语义），hover 门控不受影响。
 * 无 DOM（单测）或无 react-dom 时回退为内联渲染，保持 #14 回归覆盖。
 * 模块级稳定组件：与 TemplateModal 同理，避免父级重渲染时卸载重置。
 */
export function TopPortal(props: any): any {
  const react = getReact()
  if (!react) return null
  const reactDom = getReactDom()
  if (typeof document === 'undefined' || !reactDom || typeof reactDom.createPortal !== 'function') {
    return props.children
  }
  const attr = props.rootAttr || 'data-dsh-prompt-top-root'
  const holder = react.useMemo(() => {
    try {
      const el = document.createElement('div')
      el.setAttribute(attr, '')
      return el
    } catch (e) { return null }
  }, [attr])
  react.useEffect(() => {
    if (!holder) return
    try { document.body.appendChild(holder) } catch (e) { /* ignore */ }
    return () => { try { document.body.removeChild(holder) } catch (e) { /* ignore */ } }
  }, [holder])
  if (!holder) return props.children
  return reactDom.createPortal(props.children, holder)
}

/**
 * 弹窗顶层 Portal（#21）：新增/编辑/删除确认弹窗经 TopPortal 挂到 body，
 * 逃离面板层叠上下文（compact 面板 PANEL_Z 上下文 / 设置页 settings.section 上下文）。
 * #40 起导出：更新弹窗复用同一套顶层机制与同一个 rootAttr（`test:issue-21` 钉着这条）。
 */
export function ModalPortal(props: any): any {
  const react = getReact()
  if (!react) return null
  return react.createElement(TopPortal, { rootAttr: 'data-dsh-prompt-modal-root' }, props.children)
}

/**
 * 浮层顶层 Portal（#21 R2）：compact 选择浮层经 TopPortal 挂到 body。
 * 真机 R1 证实：浮层留在 conversation.input.overlay 内时 PANEL_Z=9999 仍被右侧面板盖住——
 * 数值从不是问题（宿主面板 host z=25/面板 z=40/drop 遮罩 z=1000，见 dsh-better-sidebar 实测），
 * 问题是 slot 祖先层叠上下文把整棵子树压平。仅 overlay 实例（PanelHost）用，设置页保持内联。
 */
export function PanelPortal(props: any): any {
  const react = getReact()
  if (!react) return null
  return react.createElement(TopPortal, { rootAttr: 'data-dsh-prompt-panel-root' }, props.children)
}

export function TemplateBrowser(props: BrowserProps): any {
  const react = getReact()
  if (!react) return null
  const h = react.createElement
  const { compact, inputActions, useInput } = props

  const langState = react.useState(resolveLocale())
  const lang = langState[0]
  const tickState = react.useState(0)
  const setTick = tickState[1]
  // #70 P6a：云整行单选互斥（悬浮 compact 与设置页共用同一顶部，见 cloudNodes）。
  // #141：单一选中态 Selection|null——null=无选择=不过滤（'全部' 归一到 null，不保留显式值）；
  // scope 'preset'=仅内置 / scope 'custom'=仅自建 / word=用户词原文，matchLabel 单选包含；
  // 点已选项回 null（toggle），天然互斥。带 kind 的取值让「范围身份」与「用户词身份」结构性不可混。
  const selectedState = react.useState(null as Selection | null)
  const selected = selectedState[0]
  const qState = react.useState('')
  const q = qState[0]
  const modalState = react.useState(null as ModalState | null)
  const modal = modalState[0]
  // #149：设置入口的失败反馈态（跳转是异步 DOM 兜底，失败必须可见，不许静默 —— 见底栏 ③ 动作行）。
  const goHintState = react.useState(false)
  const goHint = goHintState[0]
  // #190 契约钩子：设置跳转的导航状态（idle → navigating → ok / failed），失败原因同时落到
  // data-dsh-prompt-go-settings-error。真机用例不用再靠「面板有没有关」猜跳转成功与否。
  const goNavState = react.useState({ phase: 'idle', error: '' } as { phase: string; error: string })
  const goNav = goNavState[0]
  /**
   * #77 设置页折叠（默认收起）：只渲染头行，列表整块不挂载。
   * 只认「compact 为假 + 调用方显式给了 collapsible」——悬浮面板永远是展开的，
   * 不传这个 prop 的挂载（含全部既有回归脚本）行为一字不动。
   */
  const collapsible = !compact && !!props.collapsible
  const listOpenState = react.useState(false)
  const listOpen = listOpenState[0]
  const showList = !collapsible || listOpen
  const posState = react.useState(null as { left: number; bottom: number } | null)
  const pos = posState[0]
  const rootRef = react.useRef(null as any)
  const listRef = react.useRef(null as any)
  const highlightState = react.useState(null as string | null)
  const highlightId = highlightState[0]
  // #88 行强调态（父级持 id，避免 hooks 进 map）：hover=鼠标悬停/键盘进焦，pressed=鼠标按下/触屏按住统一态（Pointer+Mouse 双轨，不做独立 long-press 计时）。
  const hoverState = react.useState(null as string | null)
  const hoverId = hoverState[0]
  const pressedState = react.useState(null as string | null)
  const pressedId = pressedState[0]
  // #74、#200 全文展开只改变当前列表，不写存储、不触发插入。
  const expandedState = react.useState(new Set<string>())
  const expanded = expandedState[0]
  const revealPreview = react.useRef(null as string | null)
  const toggleExpanded = (id: string) => {
    if (compact) revealPreview.current = expanded.has(id) ? null : id
    expandedState[1]((prev: Set<string>) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  // #34：搜索框交互状态——聚焦/拼音组词期抑制 hover 自动关窗（#14 家族延续）。
  // 中文组词语义：compositionstart→end 整段只算一次输入，期间任何杂散 mouseleave
  //（布局抖动/滚动重命中）都不应 schedulePanelClose(150) 关窗；设置页（compact=false）无 hover 语义，不碰全局门控。
  const focusState = react.useState(false)
  const searchFocused = focusState[0]
  const compState = react.useState(false)
  const composing = compState[0]
  // #83 远程大列表本体（只动 TemplateBrowser 分支）：总闸开=大、关=小，零中间态。
  // #132 标签区已移除：不再持有远程选中态；过滤只走搜索框全文（含标签可达），域 matchLabel/haystack 不动。
  const remoteQState = react.useState('')
  const remoteQ = remoteQState[0]
  const remotePageState = react.useState(0)
  const remotePage = remotePageState[0]
  const remoteSearchState = react.useState(false)
  const remoteSearchOpen = remoteSearchState[0]
  const remoteFocusState = react.useState(false)
  const remoteSearchFocused = remoteFocusState[0]
  const remoteCompState = react.useState(false)
  const remoteComposing = remoteCompState[0]
  /** 抑制解除后补关窗（真 bug 修复的执行位，决策见 shouldCompensateClose）。
   * otherSuppressed 由调用方按“除本次解除项之外的剩余抑制理由”传入（闭包 state 现值）；
   * 指针位置经 :hover 只读探测。任何探测异常一律不排（沿旧行为）。 */
  const maybeCloseAfterSuppress = (otherSuppressed: boolean): void => {
    try {
      if (!compact || otherSuppressed) return
      const g: any = typeof globalThis !== 'undefined' ? globalThis : null
      const w: any = (typeof window !== 'undefined' ? (window as any) : (g && g.window)) || null
      let hoverCapable = false
      try { hoverCapable = !!(w && typeof w.matchMedia === 'function' && w.matchMedia('(hover: hover)') && w.matchMedia('(hover: hover)').matches) } catch (e) { hoverCapable = false }
      if (!hoverCapable) return
      const doc: any = typeof document !== 'undefined' ? document : ((g && g.document) || null)
      let entry: any = null
      try { entry = doc && typeof doc.querySelector === 'function' ? doc.querySelector('[data-dsh-prompt-entry]') : null } catch (e) { entry = null }
      const rootEl: any = (rootRef as any) ? (rootRef as any).current : null
      if (!shouldCompensateClose({ compact, otherSuppressed, hoverCapable, entryHovered: matchesHover(entry), rootHovered: matchesHover(rootEl) })) return
    } catch (e) { return }
    schedulePanelClose(150)
  }
  const orientState = react.useState('landscape' as RemoteOrientation)
  const remoteOrient = orientState[0]
  const remoteTickState = react.useState(0)
  void remoteTickState[0]

  // 面板打开事件（#49）：只记形态与条数，不记模板名与搜索词。
  react.useEffect(() => {
    logEvent('panel.open', { mode: compact ? 'compact' : 'full', rows: allTemplates().length })
  }, [])

  // 正上方对齐 ⚡Prompt 按钮（仅紧凑面板/popover）：fixed + 按钮视口 rect
  // 列表左缘与按钮左缘垂直对齐（left = btn.left）；列表底边在按钮顶边之上 → 整体位于按钮正上方
  // #35：绘制前定位 + 未定位前隐藏 + 失败重试。pos 初始 null 时 fallback left:0/bottom:0
  // 就是屏幕左下角——此前 useEffect 首帧后才 compute，失败即永久卡死（点击开偶发，悬停开正常）。
  // layout effect 让首帧即正确；按钮查不到/rect 全零视为未找到等下一帧（至多 10 次），
  // 仍失败则回退到可见的左下附近（保证可用，不静默消失）；设置页无 hover 语义不参与。
  const useIsomorphicLayout = (react as any).useLayoutEffect || react.useEffect
  useIsomorphicLayout(() => {
    if (!compact) return
    let disposed = false
    let raf: any = null
    let timer: any = null
    let tries = 0
    const clearPending = () => {
      try {
        if (raf !== null && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(raf)
        if (timer !== null) clearTimeout(timer)
      } catch (e) { /* ignore */ }
      raf = null; timer = null
    }
    const compute = (): boolean => {
      try {
        const btn = typeof document !== 'undefined' ? document.querySelector('[data-dsh-prompt-entry]') : null
        if (!btn) return false
        const br = (btn as HTMLElement).getBoundingClientRect()
        // 按钮不可见（rect 全零，多为挂载时序/宿主重排中）→ 视为未找到，不提交垃圾位置
        if (br && br.width === 0 && br.height === 0 && br.left === 0 && br.top === 0) return false
        const vw = typeof window !== 'undefined' ? window.innerWidth : 1280
        const vh = typeof window !== 'undefined' ? window.innerHeight : 800
        const width = 560
        let left = br.left
        if (left < 8) left = 8 // 左越界贴左
        if (left + width > vw - 8) left = Math.max(8, vw - width - 8) // 右越界回挤
        if (!disposed) posState[1]({ left, bottom: vh - br.top + 8 }) // 面板底边 = 按钮顶边上方 8px
        return true
      } catch (e) { return false }
    }
    const again = () => {
      raf = null; timer = null
      if (disposed) return
      if (compute()) return
      if (++tries < 10) {
        if (typeof requestAnimationFrame !== 'undefined') raf = requestAnimationFrame(again)
        else timer = setTimeout(again, 50)
      } else if (!disposed) {
        // 定位回退（#49 起走统一日志能力）：记事件与重试次数，不记坐标与页面内容。
        logEvent('panel.position.fail', { attempts: tries })
        posState[1]({ left: 8, bottom: 8 }) // 终极回退：可见可点，不静默消失
      }
    }
    again()
    const onResize = () => { compute() }
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', onResize)
    }
    return () => { disposed = true; clearPending(); if (typeof window !== 'undefined') window.removeEventListener('resize', onResize) }
  }, [])

  // 语言跟随：共享单例订阅器（html[lang] 兜底 + 宿主 locale 服务快照），
  // 不再各面自挂 MutationObserver（#137；观察者与去重都在 locale.ts 一处）
  react.useEffect(() => subscribeLocale((l) => { langState[1](l) }), [])

  // #14 回归：紧凑浮层弹窗打开期间抑制 hover 自动关窗（含入口按钮的 schedulePanelClose）
  // - 本地根节点 hover 同步抑制（防御式） + 全局 gate（覆盖入口按钮）
  // - #34 扩展：搜索框聚焦/组词期同样抑制——用户正在输入时杂散 leave 不关窗；
  //   显式关闭（×/插入/toggle 调 setPanelOpen(false)）不受抑制影响，不会粘住。
  // deps 用 !!modal 避免对象身份抖动；onCancel/onOk/输入框处理器中同步清门控以消除 effect 下一帧前的竞态窗口
  react.useEffect(() => {
    if (!compact) return
    if (modal || searchFocused || composing || remoteSearchFocused || remoteComposing) setHoverCloseSuppressed(true)
    else setHoverCloseSuppressed(false)
    return () => { setHoverCloseSuppressed(false) }
  }, [compact, !!modal, searchFocused, composing, remoteSearchFocused, remoteComposing])

  const refresh = () => setTick((n: number) => n + 1)
  const t = (k: keyof typeof STR) => tr(lang, STR[k])

  // #20 直接切换：挂载即拉 host 快照，host 变更经订阅刷新（内存缓存同步写后已 refresh，此处补异步到达）
  react.useEffect(() => {
    let on = true
    ensureLoaded().then(() => { if (on) refresh() }, () => undefined)
    const off = subscribeStore(() => { if (on) refresh() })
    return () => { on = false; off() }
  }, [])

  // #83 远程偏好订阅 + 方向偏好（去宿主化：视口推导为 auto 档的输入，锁定档直接覆盖，不读宿主）。
  react.useEffect(() => {
    let on = true
    try { ensureRemoteLoaded().then(() => { if (on) remoteTickState[1]((n: number) => n + 1) }, () => undefined) } catch (e) { /* ignore */ }
    let off: (() => void) | null = null
    try { off = subscribeRemote(() => { if (on) remoteTickState[1]((n: number) => n + 1) }) } catch (e) { /* ignore */ }
    return () => { on = false; try { if (off) off() } catch (e) { /* ignore */ } }
  }, [])
  // 视口方向（auto 档的输入）：只存视口推导值，最终方向由方向偏好解析（锁定覆盖）。
  react.useEffect(() => {
    if (!compact) return
    const update = (): void => {
      try {
        const w = (globalThis as any).window
        const iw = w && typeof w.innerWidth === 'number' ? w.innerWidth : (typeof window !== 'undefined' ? (window as any).innerWidth : undefined)
        const ih = w && typeof w.innerHeight === 'number' ? w.innerHeight : (typeof window !== 'undefined' ? (window as any).innerHeight : undefined)
        if (typeof iw === 'number' && typeof ih === 'number') orientState[1](deriveRemoteOrientation(iw, ih))
      } catch (e) { /* ignore */ }
    }
    update()
    try {
      const w = (globalThis as any).window
      if (w && typeof w.addEventListener === 'function') {
        w.addEventListener('resize', update)
        return () => { try { w.removeEventListener('resize', update) } catch (e) { /* ignore */ } }
      }
      if (typeof window !== 'undefined' && typeof (window as any).addEventListener === 'function') {
        (window as any).addEventListener('resize', update)
        return () => { try { (window as any).removeEventListener('resize', update) } catch (e) { /* ignore */ } }
      }
    } catch (e) { /* ignore */ }
    return () => undefined
  }, [compact])

  // 列表组装（#23 + #70 P6a）：整行单选互斥，无短路，无双维 AND；
  // null=无选择=不过滤；预制/自定义按 builtin 布尔（继承旧 tab=自定义语义：旧短路 if (tab===CUSTOM_TAG) return !x.builtin）；
  // 行动词按统一标签包含（matchLabel 单选，跨内置自建）；旧阶段页签（执行前/中/后）无等价 UI，走搜索可达。
  // #141：分支按 Selection 的 kind 收敛 —— 用户词走原文比对，绝不经过别名归一（见 selected 分支与云行注释）。
  // 搜索框保留全文检索（haystack）兼容。排序（#68）：悬浮置顶簇聚底，设置页忽略置顶只留用量降序。
  // #165 屏蔽预制：hide=true 时可见池去掉内置（缺省=屏蔽，loadHidePreset 读侧已归一）；
  // 预制钮与预置独占词一并消失（见 cloudNodes）；卡在预制范围/预置独占词上的旧 selected
  // 一律回落为不过滤（云里已点不到它们；不清会剩一个看不见的过滤器，把列表抽空）。
  const hide = loadHidePreset()
  const pool = visibleTemplates()
  const customs = pool.filter((x) => !x.builtin)
  const customWordSet: Set<string> | null = hide
    ? new Set(customs.reduce((acc: string[], x) => acc.concat(templateLabels(x)), [] as string[]))
    : null
  const effSelected: Selection | null = (hide && selected !== null && (
    (selected.kind === 'scope' && selected.key === SCOPE_PRESET) ||
    (selected.kind === 'word' && !!customWordSet && !customWordSet.has(selected.word))
  )) ? null : selected
  const list = pool.filter((x) => {
    // #70 P6a 单选互斥：selected 唯一分支（#141 起按身份 kind 分支）；
    // 标签选择只影响面板。智能卡共用屏蔽偏好，显式 /prompt 和 /p 始终检索全部模板。
    if (isNoFilter(effSelected)) return true
    const sel = effSelected as Selection
    if (sel.kind === 'word') return matchLabel(x, sel.word)
    return sel.key === SCOPE_PRESET ? x.builtin : !x.builtin
  })
  const ql = q.trim().toLowerCase()
  // 搜索与 /prompt 触发源共用检索底座（名称/正文/领域/阶段/动作/标签）
  const filtered = ql
    ? list.filter((x) => templateHaystack(x).indexOf(ql) >= 0)
    : list
  // 悬浮列表 bottom-up（#68）：compact 浮层置顶簇聚底；设置页忽略置顶、只留用量降序
  const sorted = compact ? sortedTemplatesBottomUp(filtered) : sortedTemplates(filtered)

  // #83 远程大列表数据（纯视图模型输入输出；排序与匹配复用既有收敛点，不另起第二套）。
  // 标签域收敛为全部加在用动态词单选（预制与自定义平权，走 matchLabel 单选包含）。
  // #165：远程与悬浮/设置吃同一个可见池（屏蔽中预制不进大列表，按钮只管翻全局开关）。
  const remotePrefs = getRemotePrefs()
  const isRemoteBig = compact && !!remotePrefs.enabled
  // #132 标签区移除：远程不再按标签收敛，全量直通搜索（搜标签词仍经 haystack 可达）
  const remoteListBase = pool
  const remoteQl = remoteQ.trim().toLowerCase()
  const remoteFiltered = remoteQl
    ? remoteListBase.filter((x) => templateHaystack(x).indexOf(remoteQl) >= 0)
    : remoteListBase
  const remoteSorted = sortedTemplatesBottomUp(remoteFiltered)
  // 最终方向（#110 检测统一）：显式偏好赢；auto 取环境方向缓存（整机桥已知值），缺席回落视口推导。
  // 只读缓存，永不触发网络（新鲜度由设置页/开关流负责）。
  const remotePref = (remotePrefs as any).orientation || 'auto'
  let remoteEnv: unknown = null
  try {
    const e = getEnvOrientation()
    remoteEnv = e ? e.orientation : null
  } catch (err) { remoteEnv = null }
  const remoteFinalOrient: RemoteOrientation = resolveEffectiveOrientation(remotePref, remoteEnv, remoteOrient)
  const remoteView = computeRemoteView({
    ids: remoteSorted.map((x) => x.id),
    page: remotePage,
    orientation: remoteFinalOrient,
    enabled: !!remotePrefs.enabled,
    size: (remotePrefs as any).size,
    hostCaps: { hasSystemOrientation: false, hasSystemFont: false, hasStableOpen: false },
    searchOpen: remoteSearchOpen,
    density: (remotePrefs as any).density,
  })
  // #90 仅切密度页码归零（方向切换不动页码；纯手动，无自动切档逻辑）。
  const remoteDensity = normalizeRemoteDensity((remotePrefs as any).density)
  react.useEffect(() => {
    remotePageState[1](0)
  }, [remoteDensity])
  const remoteById = new Map(remoteSorted.map((x) => [x.id, x]))
  const remoteUsage = loadUsage()

  // bottom-up 浮层：打开 / 过滤变化后自动滚到底部，首屏即见最常用
  // 使用双 rAF + setTimeout 兜底，确保在 fixed 定位与 flex 布局完成后再滚动；对短列表（无滚动）也保持在底部
  react.useEffect(() => {
    if (!compact) return
    const el = listRef.current as any
    if (!el) return
    let raf1: any, raf2: any, tid: any
    const scroll = () => { try { el.scrollTop = el.scrollHeight } catch (e) { /* ignore */ } }
    if (typeof requestAnimationFrame !== 'undefined') {
      raf1 = requestAnimationFrame(() => { raf2 = requestAnimationFrame(scroll); tid = setTimeout(scroll, 50) })
    } else {
      tid = setTimeout(scroll, 30)
    }
    return () => { try { if (raf1) cancelAnimationFrame(raf1); if (raf2) cancelAnimationFrame(raf2); clearTimeout(tid) } catch (e) { /* ignore */ } }
  }, [compact, selected, q, filtered.length, sorted.length])

  // #165：条数分解按**可见池**算（屏蔽中预制计 0，与 tab/列表所见一致，不撒谎）。
  const presetCount = hide ? 0 : PRESET_TEMPLATES.length
  const customCount = customs.length

  // 大小跟随开关（2026-09-29 用户拍板；#160 改锚后倍数只由 #92 字桥写进宿主内容字变量，
  // 自家面经 scaledBaseFontSize 只吃一遍，此处不再自算倍数）。

  // ── 样式（DSH 主题变量）──
  const base = 'var(--dsw-alias-label-primary)'
  const muted = 'var(--dsw-alias-label-secondary)'
  const dim = 'var(--dsw-alias-label-tertiary)'
  const line = '1px solid var(--dsw-alias-border-l1)'
  // #149 紧凑浮层底边锚点（px，来自定位 effect 的 pos.bottom，= 入口按钮顶边上方 8px）。
  // 未定位时为 0（此刻面板 visibility:hidden，算出来的上限用不上）。
  const panelBottom = (pos && typeof pos.bottom === 'number') ? pos.bottom : 0
  const panelStyle: any = compact
    ? {
        position: 'fixed', left: (pos && pos.left) || 0, bottom: (pos && pos.bottom) || 0,
        // #35：未定位前隐藏——宁可晚一帧出现，也不闪现在屏幕左下角
        visibility: pos ? 'visible' : 'hidden',
        zIndex: PANEL_Z, width: 560,
        // #149：只封上限、不封高度 —— 上限 = 底边锚点（入口按钮上方 8px）到屏顶安全边（8px）。
        // calc 相对视口：窗口怎么变，可用的最大高度自己跟着算；实际高度由内容决定（见 listStyle）。
        maxHeight: 'calc(100vh - ' + panelBottom + 'px - 8px)',
        display: 'flex', flexDirection: 'column',
        ...panelBackground(),
        border: '1px solid var(--dsw-alias-border-inverted)',
        borderRadius: 12, boxShadow: 'var(--dsw-shadow-lv3)', overflow: 'hidden',
        // 常规紧凑浮层同样跟字号档（#160 改锚：经收敛点只吃一遍，子项 em 全跟；宽度 560 与高度上限见 maxHeight）。
        fontFamily: 'var(--dsw-font-family)', fontSize: scaledBaseFontSize(remotePrefs.enabled, remotePrefs.size), color: base,
      }
    : {
        display: 'flex', flexDirection: 'column', gap: 6, padding: '6px 8px',
        // #116：设置页折叠小列表跟远程档（var 基重算，与设置页根/悬浮小列表同构；禁用 1em 基，防复乘）。
        fontFamily: 'var(--dsw-font-family)', fontSize: scaledBaseFontSize(remotePrefs.enabled, remotePrefs.size), color: base,
      }
  // #167：头行允许换行利用纵向空白（flexWrap:wrap，默认两行；1x 单行时像素不变，多行时 rowGap 给行距，em 化跟档）。
  // minWidth:0 让容器可收缩后换行，而不是溢出重叠。justifyContent 保持 space-between（垫片 flex:1 吸走空闲，1x 与 flex-start 同形）。
  const headStyle: any = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 8px', borderBottom: line, flexWrap: 'wrap', rowGap: '0.15em', minWidth: 0 }
  // #167：标题整块不换行不收缩（短串 1x 无视觉差，高档整块换行不再与计数交错）。
  const titleStyle: any = { fontWeight: 700, fontSize: '1em', whiteSpace: 'nowrap', flex: 'none' }
  const addBtn: any = { width: 26, height: 26, borderRadius: 7, border: line, background: 'var(--dsw-alias-bg-layer-3)', color: 'var(--dsw-specific-accent,#f0a45c)', fontSize: '1.2em', lineHeight: 1, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }
  // #165 需求 1：关闭显眼化 —— 描边框常驻（26×26 几何不动，只加框；hover 整颗变红走 BAR_UI_CSS）。
  const closeBtn: any = { width: 26, height: 26, borderRadius: 7, border: line, background: 'transparent', color: dim, fontSize: '1.2em', lineHeight: 1, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }
  // #165 屏蔽钮（C 方案定稿：实线边框 + 8px 圆角 + 4px 12px 垫衬，跟＋新增同族；
  // 幽灵态永不整块发黄，状态只走眼睛图标开合 + 双色：睁眼=accent 橙"点它展示"，闭眼斜线=dim 灰"点它藏起"；
  // 文案动作式：屏蔽中"展示预制模板"，展示中"屏蔽预制模板"）。
  // #179 收敛：外形走模块级 GHOST_PILL_STYLE、眼睛几何走 PresetEyeIcon —— 设置页行首图标与底栏同一份，
  // 不再各画一套。定义在样式区（远程分支之前）：小列表底栏与大列表底栏共用同一枚，大列表先渲染。
  const hideBtnStyle: any = { ...GHOST_PILL_STYLE }
  const hideToggleNode = (hookKey: string): any => h('button', {
    key: hookKey, style: hideBtnStyle,
    'data-dsh-prompt-hide': '1',
    'aria-pressed': hide ? 'true' : 'false',
    title: t(hide ? 'showPreset' : 'hidePreset'),
    'aria-label': t(hide ? 'showPreset' : 'hidePreset'),
    onMouseDown: keepComposerFocus,
    onClick: () => { saveHidePreset(!hide); refresh() },
  }, h(PresetEyeIcon, { open: hide }), ' ' + t(hide ? 'showPreset' : 'hidePreset'))
  // #70 P6a 云行布局（顶部唯一行；flexWrap 承接自定义词增多时的换行）。
  const cloudRowStyle: any = { display: 'flex', gap: 4, padding: '3px 8px 0', flexWrap: 'wrap' }
  // #70 P6a 云按钮（全部/范围钮与行动词共用同一手感；首行 tabBtn 已随页签删除）。
  const cloudBtn = (on: boolean): any => ({
    padding: '2px 8px', borderRadius: 999, border: line, background: on ? 'var(--dsw-alias-bg-layer-3)' : 'transparent',
    color: on ? base : muted, cursor: 'pointer', fontFamily: 'var(--dsw-font-family)', fontSize: '0.85em',
  })
  const searchStyle: any = { margin: '5px 8px 4px', padding: '5px 9px', borderRadius: 8, border: line, background: 'var(--dsw-alias-bg-layer-3)', color: base, fontFamily: 'var(--dsw-font-family)', fontSize: '0.96em', outline: 'none' }
  // #150 紧凑浮层：搜索框与动作同处一行 —— 它吃掉全部弹性宽度（唯一输入口，宽度优先级最高），外边距交给行容器。
  // 实测（比例尺 1.743）：固定内容仅约 183px/544px，搜索框能拿到 ~361px；空间再紧也只压搜索框，不换行。
  const searchStyleCompact: any = { ...searchStyle, margin: 0, flex: '1 1 auto', minWidth: 0 }
  // #149 紧凑浮层列表区：内容自适应 —— 不写死高度（旧的固定 360 只装得下约 10 行，就是需求里那个「上限」）。
  // 条目多：面板向上长，长到面板 maxHeight 上限后由这里内滚；条目少：面板缩矮，最常用的照样贴着底栏。
  // #150：按用户口径去掉「下限 5 行」—— 高度**完全**由内容决定（1 条就 1 行高、空态就一行提示），
  // 只剩两条约束：面板 maxHeight（上限）＋ 这里 overflow:auto（超出内滚）。minHeight:0 明写，
  // 是给 flex 收缩留活口（滚动容器的自动最小尺寸本就是 0，写明免得日后被当成"漏了下限"补回来）。
  const listStyle: any = compact
    ? { flex: '0 1 auto', minHeight: 0, overflow: 'auto', padding: '2px 2px 4px', display: 'flex', flexDirection: 'column' }
    : { padding: '2px 2px 8px' } // 设置页：自然高度，由宿主设置面板整页滚动
  const itemStyle: any = { display: 'flex', gap: 6, borderRadius: 8, cursor: 'pointer', alignItems: compact ? 'center' : 'flex-start', padding: compact ? '3px 6px' : '4px 2px', transition: 'background-color .12s ease' }
  // #88 行强调 token（沿用仓内既有语义，不新造色）：hover=交互 hover，pressed=交互 active 回退层 3（比 hover 深一档）。
  const ROW_HOVER_BG = 'var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2, rgba(255,255,255,.06)))'
  const ROW_PRESSED_BG = 'var(--dsw-alias-interactive-bg-active, var(--dsw-alias-bg-layer-3))'
  const pinStyle = (on: boolean): any => ({ flex: 'none', width: 20, height: 20, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', border: 0, background: 'transparent', borderRadius: 6 })
  const nmStyle: any = { flex: '0 1 auto', minWidth: 0, fontSize: '0.98em', color: base, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }
  const fullTextStyle: any = {
    flex: 'none', minWidth: 0, margin: compact ? '2px 8px 6px 32px' : '5px 0',
    padding: '8px 10px', borderRadius: 8, background: 'var(--dsw-alias-bg-layer-2)',
    color: base, fontSize: '0.92em', lineHeight: 1.6, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
    cursor: 'text', userSelect: 'text', maxHeight: 'min(40vh, 24em)', overflowY: 'auto',
  }
  // 勋章式标签：填充底色 + 精致胶囊
  const tagStyle: any = { flex: 'none', fontSize: '0.7em', fontWeight: 500, color: muted, background: 'var(--dsw-alias-bg-layer-3)', border: '1px solid var(--dsw-alias-border-l2)', padding: '0 7px', borderRadius: 999, lineHeight: '15px', letterSpacing: '0.02em', whiteSpace: 'nowrap' }
  const actStyle: any = { display: 'flex', gap: 4, flex: 'none' }
  const actBtn = (danger?: boolean): any => ({ border: line, background: 'transparent', color: danger ? 'var(--dsw-specific-danger,#e06c75)' : dim, cursor: 'pointer', fontSize: '0.85em', padding: '1px 8px', borderRadius: 999, fontFamily: 'var(--dsw-font-family)', whiteSpace: 'nowrap' })
  const footStyle: any = { padding: '8px 12px', borderTop: line, display: 'flex', justifyContent: 'space-between', fontSize: '0.85em', color: dim }
  const footLink: any = { color: 'var(--dsw-specific-accent,#f0a45c)', cursor: 'pointer', textDecoration: 'none', background: 'transparent', border: 0, fontFamily: 'var(--dsw-font-family)', fontSize: '0.85em' }

  // ── 操作 ──
  const handlePick = (x: PromptTemplate) => { onPick(x, useInput, inputActions) }

  const handlePin = (e: any, x: PromptTemplate) => {
    e.stopPropagation()
    const r = togglePin(x.id)
    if (!r.ok) { alert(t('pinFull')) }
    refresh()
  }

  const handleCopy = (e: any, id: string) => {
    e.stopPropagation()
    // #142 边缘裁决 a：新建那一刻按当前订阅 lang 取一次后缀（已存 name 永不改写）
    const c = copyPresetToCustom(id, tr(lang, STR.copySuffix))
    if (!c) return
    // 创建反馈：自动置顶（容量允许）→ 切选中态为「自定义」（单选互斥下天然清行动，无需双维分清；
    // 旧 tab=自定义短路天然可见，新单选表达切到自定义即保可见）→ 高亮新项 → 滚入视野
    const r = togglePin(c.id)
    selectedState[1](scopeSelection(SCOPE_CUSTOM))
    highlightState[1](c.id)
    refresh()
    setTimeout(() => {
      highlightState[1](null)
      try {
        const el = typeof document !== 'undefined' ? document.querySelector('[data-dsh-prompt-id="' + c.id + '"]') : null
        if (el) (el as HTMLElement).scrollIntoView({ block: 'nearest' })
      } catch (err) { /* ignore */ }
    }, 1600)
  }

  const handleDel = (e: any, x: PromptTemplate) => {
    e.stopPropagation()
    modalState[1]({ kind: 'del', t: x })
  }

  const handleEdit = (e: any, x: PromptTemplate) => {
    e.stopPropagation()
    modalState[1]({ kind: 'edit', t: x })
  }

  // ── 弹窗（新增/编辑/删除确认）── 模块级稳定组件：内联函数组件会在父级每次重渲染时被卸载重建 → 输入内容丢失
  // #21 顶层化：经 ModalPortal 挂到 document.body，逃离面板层叠上下文（无 DOM/无 react-dom 时回退内联，#14 行为不变）
  let modalNode: any = null
  if (modal) {
    if (modal.kind === 'add' || modal.kind === 'edit') {
      modalNode = h(ModalPortal, { key: 'portal-tplmodal-' + modal.kind + (modal.t ? '-' + modal.t.id : '') }, [
        h('div', { key: 'tplmodal-' + modal.kind + (modal.t ? '-' + modal.t.id : '') }, [
          h(TemplateModal, {
            kind: modal.kind, tpl: modal.t, t,
            onCancel: () => { setHoverCloseSuppressed(false); modalState[1](null); maybeCloseAfterSuppress(searchFocused || composing || remoteSearchFocused || remoteComposing) },
            onOk: (f: { name: string; labels: string[]; body: string; color?: string; outline?: boolean }) => {
              // #158：color 为 undefined ＝「这一项没动过」（编辑时保持存量原样、新增时不写这个键）；
              // '' ＝ 用户点了「默认」（编辑时清掉这个键）。两者不能混用 —— 把 undefined 当清除用会误删存量颜色。
              if (modal.kind === 'edit' && modal.t) { updateCustom(modal.t.id, f) }
              else { addCustom(f.name, f.labels, f.body, f.color || undefined, f.outline === false ? false : undefined) }
              setHoverCloseSuppressed(false); modalState[1](null)
              maybeCloseAfterSuppress(searchFocused || composing || remoteSearchFocused || remoteComposing)
              refresh()
            },
          }),
        ]),
      ])
    } else if (modal.kind === 'del' && modal.t) {
      modalNode = h(ModalPortal, { key: 'portal-del-' + modal.t.id }, [
        h('div', { key: 'del-' + modal.t.id }, [
          h(ConfirmDelete, {
            tpl: modal.t, t,
            onCancel: () => { setHoverCloseSuppressed(false); modalState[1](null); maybeCloseAfterSuppress(searchFocused || composing || remoteSearchFocused || remoteComposing) },
            onOk: () => { removeCustom(modal.t!.id); setHoverCloseSuppressed(false); modalState[1](null); maybeCloseAfterSuppress(searchFocused || composing || remoteSearchFocused || remoteComposing); refresh() },
          }),
        ]),
      ])
    }
  }

  // REMOTE-BIG-LIST-START (#83 大列表十二槽本体：只动 TemplateBrowser 分支)
  // 远程开=大列表分支：固定十二槽、虚线空位、搜索收起行内顶起、#132 标签区已移除、
  // 置顶聚底复用既有排序、卡面标题加简介各一行、底栏新增+搜索+大翻页同栏、字号控件三档乘数。
  // 定位取锚点上方全部可用高度、宽度近全宽；内部以相对单位随面板缩放。
  if (isRemoteBig) {
    const remoteCols = remoteView.cols
    const remoteRows = remoteView.rows
    const remoteFontScale = remoteView.fontScale
    const remoteControlScale = remoteView.controlScale
    const remoteThin = 'thin solid var(--dsw-alias-border-l1)'
    const remotePanelStyle: any = {
      position: 'fixed',
      left: '1%', right: '1%', top: '1%',
      bottom: (pos && typeof pos.bottom === 'number') ? pos.bottom : '1%',
      zIndex: PANEL_Z,
      display: 'flex', flexDirection: 'column',
      overflow: 'hidden',
      ...panelBackground(),
      border: remoteThin,
      borderRadius: '0.75em',
      fontFamily: 'var(--dsw-font-family)',
      fontSize: 'calc(1em * ' + remoteFontScale + ')',
      color: base,
    }
    const remoteMetaStyle: any = { fontSize: '0.85em', color: dim, whiteSpace: 'nowrap' }
    const remoteCloseStyle: any = {
      marginLeft: 'auto', flex: 'none',
      width: '2.5em', height: '2.5em', borderRadius: '50%',
      border: remoteThin, background: 'transparent', color: dim,
      fontSize: '1em', lineHeight: 1, cursor: 'pointer',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }
    const remoteGridStyle: any = {
      flex: '1 1 auto', minHeight: '0', minWidth: '0',
      display: 'grid',
      gridTemplateColumns: 'repeat(' + remoteCols + ', minmax(0, 1fr))',
      gridTemplateRows: 'repeat(' + remoteRows + ', minmax(0, 1fr))',
      // 空白不跟字号等比：gap/padding 用 rem 固定，字大只长字不长空白（0.75em 标记留给圆角以保回归）。
      gap: '0.5rem', padding: '0.5rem', overflow: 'hidden', alignContent: 'stretch',
    }
    const remoteCardStyle = (custom: boolean, pinned: boolean, hover: boolean, pressed: boolean): any => ({
      minWidth: '0', minHeight: '0', overflow: 'hidden',
      // 卡片是悬浮页脚的定位锚（页脚 absolute 右下压简介，position 不可删）。
      position: 'relative',
      // 自上而下=标题 → 简介（独享剩余、底边硬裁），页脚悬浮不占行。
      display: 'flex', flexDirection: 'column', justifyContent: 'flex-start', gap: '0.25rem',
      padding: '0.5rem', borderRadius: '0.75em',
      // 预制 / 自建只看边框颜色（远程用户拍板）：自建=accent 边，预制=默认细边；
      // 置顶=accent 粗边（覆盖），按压/悬停复用 #88 行语义。
      border: pinned
        ? '0.14em solid var(--dsw-specific-accent,#f0a45c)'
        : (custom ? '0.07em solid var(--dsw-specific-accent,#f0a45c)' : remoteThin),
      background: pressed
        ? ROW_PRESSED_BG
        : hover
          ? ROW_HOVER_BG
          : (custom ? 'var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-layer-3))' : 'var(--dsw-alias-bg-layer-3)'),
      outline: pressed ? '0.07em solid var(--dsw-alias-border-l1)' : undefined,
      color: base,
      cursor: 'pointer', fontFamily: 'var(--dsw-font-family)', textAlign: 'left',
      fontSize: '1em', lineHeight: 1.3,
      transition: 'background-color .12s ease, transform .08s ease, filter .08s ease',
      transform: pressed ? 'scale(.98)' : undefined,
    })
    const remoteCardTitle: any = {
      fontSize: '1.02em', fontWeight: 700, color: base,
      whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', flex: 'none',
    }
    // 简介全文展示（2026-09-29 用户拍板：2 行 clamp 取消，卡内能放多少放多少；
    // 超长由卡片底边硬裁，不跳高——面板高度本就由锚点固定，页内卡等高由 grid 保证）。
    const remoteCardIntro: any = {
      fontSize: '0.85em', color: muted,
      whiteSpace: 'normal', overflow: 'hidden', overflowWrap: 'break-word',
      flex: '1 1 auto', minHeight: 0, lineHeight: 1.4,
    }
    // 种类徽标已删（远程用户拍板：预制/自建改看卡片边框颜色，页脚只剩红色用量数字+复制/编辑键）。
    // 用量只剩红色数字（远程用户拍板）；置顶加 ★（边框粗细已让给预制/自建+置顶，此 ★ 为置顶唯一文字信号）。
    const remoteCardUse = (pinnedCard: boolean): any => ({
      fontSize: '0.8em', color: 'var(--dsw-specific-danger,#e06c75)', flex: 'none',
      fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', fontWeight: 700,
    })
    // 苹果式三段（标题独占一行，简介独享剩余，页脚沉底）：
    // 徽标已删（预制/自建改看边框颜色），标题再也不跟任何人抢宽。
    // meta 必须 flex:1 撑满卡高（卡高由网格定死）：简介 flex:1+minHeight:0 在内收缩、
    // 超长由底边硬裁；页脚 flex:none 永远有位。之前 meta 是 flex:none（内容多高撑多高），
    // 简介根本不收缩、卡 overflow:hidden 从底边裁，页脚排最后被第一个裁掉——复制键+红数字消失。
    const remoteCardMeta: any = {
      display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: '0.25rem',
      flex: '1 1 auto', minHeight: 0, minWidth: '0',
    }
    // 悬浮页脚（用户拍板：用量数字紧贴复制键，两者合一压简介右下，内容允许重叠——
    // 简介多看几行；胶囊自带实色底，被压住的字只亏右下一小块，键永远可点）。
    const remoteCardFoot: any = {
      position: 'absolute', right: '0.5rem', bottom: '0.5rem', zIndex: 1,
      display: 'flex', alignItems: 'center', gap: '0.3rem',
      padding: '0.2rem 0.2rem 0.2rem 0.5rem', borderRadius: 999, border: remoteThin,
      background: 'var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-layer-3))',
      whiteSpace: 'nowrap',
    }
    // 卡片动作键（2026-09-29 用户拍板：图标换成文字键——“编辑/复制”明示比✎好认；
    // 细边框胶囊 + 次级灰字，不抢戏；字形跟字号档，空白用 rem 固定不跟比放大）。
    // 自建=编辑进编辑页，预制只读故=复制为自建；点动作只办事不插入（handleEdit/handleCopy 内已 stopPropagation）。
    const remoteCardAct: any = {
      flex: 'none', alignSelf: 'center', padding: '0.15rem 0.5rem',
      minHeight: '1.6rem',
      borderRadius: 999, border: '0.07em solid var(--dsw-alias-border-l2)',
      background: 'transparent',
      color: muted, cursor: 'pointer', fontSize: '0.78em', fontWeight: 600, lineHeight: 1.4,
      whiteSpace: 'nowrap',
    }
    const remoteEmptyStyle: any = {
      minWidth: '0', minHeight: '0',
      border: 'thin dashed var(--dsw-alias-border-l2)', borderRadius: '0.75em',
      background: 'transparent',
    }
    const remoteSearchRowStyle: any = {
      display: 'flex', gap: '0.5rem', padding: '0 0.5rem 0.5rem', flex: 'none',
    }
    const remoteSearchInputStyle: any = {
      flex: '1 1 auto', minWidth: '0',
      padding: '0.5rem 0.6rem', borderRadius: '0.6em', border: remoteThin,
      background: 'var(--dsw-alias-bg-layer-3)', color: base,
      fontFamily: 'var(--dsw-font-family)', fontSize: '1em', outline: 'none',
    }
    const remoteBarStyle: any = {
      display: 'flex', flexDirection: 'row', gap: '0.5rem', alignItems: 'stretch',
      padding: '0.5rem', borderTop: remoteThin,
      flex: 'none', flexWrap: 'nowrap', overflowX: 'auto', minWidth: '0',
    }
    // 底栏必须单行：#132 去标签后动作组直接左起单行不换行；
    // 动作键高度靠 stretch 齐平，宽度 em 适中、随档位放大缩小。
    const remoteActionsStyle: any = {
      display: 'flex', gap: '0.5rem', alignItems: 'stretch',
      flex: 'none', alignSelf: 'stretch',
    }
    const remoteBtnStyle = (enabledBtn: boolean): any => ({
      flex: 'none', alignSelf: 'stretch', minWidth: '2.8em',
      // 图标键：宽高全走 em，随档位放大缩小；高度靠 stretch 与底栏齐平。
      padding: '0 0.6em', borderRadius: '0.6em', border: remoteThin,
      background: enabledBtn ? 'var(--dsw-alias-bg-layer-3)' : 'transparent',
      color: enabledBtn ? base : dim,
      cursor: enabledBtn ? 'pointer' : 'default',
      opacity: enabledBtn ? 1 : 0.45,
      fontFamily: 'var(--dsw-font-family)', fontSize: '1em', fontWeight: 700,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      whiteSpace: 'nowrap', overflow: 'hidden',
    })
    // #132 标签区已删：底栏不再有弹性标签区，动作组直接左起单行；新增键防裁字单独覆写宽度。
    const remoteAddStyle: any = {
      ...remoteBtnStyle(true),
      minWidth: '4.2em', padding: '0 0.8em',
      border: '0.07em solid var(--dsw-specific-accent,#f0a45c)',
      color: 'var(--dsw-specific-accent,#f0a45c)', fontWeight: 800,
    }
    const remoteNoteStyle: any = {
      flex: 'none', padding: '0 0.75em 0.6em',
      fontSize: '0.85em', color: dim, whiteSpace: 'nowrap',
      overflow: 'hidden', textOverflow: 'ellipsis',
    }
    const remoteHover = compact
      ? { onMouseEnter: () => cancelPanelClose(), onMouseLeave: () => { if (modal || remoteSearchFocused || remoteComposing) return; schedulePanelClose(150) } }
      : null
    const remoteSlots = remoteView.slots.map((s) => {
      if (s.kind === 'empty') {
        return h('div', { key: 'empty-' + s.order, style: remoteEmptyStyle, 'data-dsh-prompt-remote-empty': '1', 'aria-hidden': 'true' })
      }
      const tpl = remoteById.get(s.id)
      if (!tpl) return h('div', { key: 'empty-' + s.order, style: remoteEmptyStyle, 'data-dsh-prompt-remote-empty': '1', 'aria-hidden': 'true' })
      // 简介取正文全文（空白压成单空格），卡内自然流排、底边硬裁——全面展示，高度不跳。
      // #178：走单行预览（剥标记 + 空白压成单空格），不显示 {{cursor}}。
      const intro = oneLinePreview(tpl.body)
      const usageN = remoteUsage[tpl.id] || 0
      const pinned = isPinned(tpl.id)
      const custom = !tpl.builtin
      // #158 名字染色（与小列表同口径：读侧权威 inkColorOf，undefined 时不动这个节点）
      const ink = inkColorOf(tpl)
      // #162 描边：颜色之上再问一句「要不要描边」（读侧权威 inkOutlineOf，缺键＝开）
      const tint = ink !== undefined && inkOutlineOf(tpl)
      // 悬停/按压视觉反馈（复用 #88 行语义：hover 高亮、pressed 加深+微缩；触屏长按即保持 pressed）。
      const cardHover = hoverId === tpl.id
      const cardPressed = pressedId === tpl.id
      const cardInteract = {
        onMouseEnter: () => hoverState[1](tpl.id),
        onMouseLeave: () => { hoverState[1](null); pressedState[1]((cur: string | null) => (cur === tpl.id ? null : cur)) },
        onMouseDown: (e: any) => { keepComposerFocus(e); pressedState[1](tpl.id) },
        onMouseUp: () => pressedState[1](null),
        onPointerDown: () => pressedState[1](tpl.id),
        onPointerUp: () => pressedState[1](null),
        onPointerCancel: () => pressedState[1](null),
        onFocus: () => hoverState[1](tpl.id),
        onBlur: () => hoverState[1](null),
      }
      // 外层用 div[role=button] 而不用 button：复制/编辑是真 button，button 套 button 非法，
      // 且部分宿主 webview 对 button 做 flex  computed 会吞掉页脚（复制键+用量数字凭空消失）。
      return h('div', {
        key: tpl.id, style: remoteCardStyle(custom, pinned, cardHover, cardPressed),
        role: 'button', tabIndex: 0,
        'data-dsh-prompt-remote-card': '1', 'data-dsh-prompt-id': tpl.id,
        // #142：title 里 labelString 段走显示映射（拼接结构不动；逻辑位不用）
        title: displayLabelString(tpl, lang),
        onClick: () => { pressedState[1](null); handlePick(tpl) },
        onKeyDown: (e: any) => {
          try {
            if (e && (e.key === 'Enter' || e.key === ' ')) {
              if (typeof e.preventDefault === 'function') e.preventDefault()
              pressedState[1](null); handlePick(tpl)
            }
          } catch (err) { /* ignore */ }
        },
        ...cardInteract,
      }, [
        h('span', { style: remoteCardMeta }, [
          // #158：remoteCardTitle 自己就是裁切盒（overflow:hidden）⇒ 上色时给 2px 纵向余量 + 同量负 margin；
          // 外层卡片有 0.5rem 内边距，1px 环落在里面，卡片不动。
          // #176：横向同理 —— 名字自身的裁切盒补 2px 横向内边距 + 同量负 margin（文字不位移、外框尺寸不变），
          // 否则首字左缘那 1px 环被裁掉。补 2px 而不是 1px：环宽 1px，1px 恰好等于环宽时环的外缘正压裁切线，
          // 子像素栅格化下 AA 外溢会被削掉一截（实测拉丁首名 @150% 只保住 50%）。依据：research/ink-ring-horizontal-clip/findings.md。
          h('span', { style: { ...remoteCardTitle, flex: 'none', minWidth: 0, ...(ink ? { color: ink, paddingBlock: 2, marginBlock: -2, paddingInline: 2, marginInline: -2 } : {}) }, ...(tint ? { [INK_TINT_ATTR]: '' } : {}) }, tpl.name),
          h('span', { style: remoteCardIntro }, intro),
        ]),
        h('span', { style: remoteCardFoot }, [
          h('span', { style: remoteCardUse(pinned), 'data-dsh-prompt-remote-use': '1' }, String(usageN) + (pinned ? ' ★' : '')),
          h('button', {
            type: 'button', style: { ...remoteCardAct, border: '0', background: 'transparent' },
            title: custom ? t('edit') : t('copy'),
            'aria-label': custom ? t('edit') : t('copy'),
            'data-dsh-prompt-remote-act': custom ? 'edit' : 'copy',
            onMouseDown: keepComposerFocus,
            onClick: (e: any) => { if (custom) handleEdit(e, tpl); else handleCopy(e, tpl.id) },
          }, custom ? t('edit') : t('copy')),
        ]),
      ])
    })
    // #132 标签节点已删（过滤只走搜索框）。
    // #190 契约钩子：远程大列表的装载态 —— 快到 store 快照未到时 loading；到了但当前视图/搜索
    // 没有卡片是 empty；有卡片是 ready。'error' 不纳入值域：持久化失败只影响偏好不影响卡片，
    // 没有可区分的失败源就不承诺（宁可少一个值，也不给真机用例一个永远等不到的状态）。
    const remoteListState = !isRemoteLoaded()
      ? 'loading'
      : (remoteView.slots.some((s: any) => s.kind !== 'empty' && !!remoteById.get(s.id)) ? 'ready' : 'empty')
    const remoteSearchToggle = (): void => {
      const next = !remoteSearchOpen
      remoteSearchState[1](next)
      if (!next) {
        remoteQState[1]('')
        remotePageState[1](0)
      }
      refresh()
    }
    return h('div', {
      ref: rootRef, style: remotePanelStyle, ...remoteHover,
      'data-dsh-prompt-remote-panel': '1',
      // #190 契约钩子：区域归属（remote）、总闸状态、列表装载态（loading/ready/empty）。
      'data-dsh-prompt-panel-surface': 'remote',
      'data-dsh-prompt-remote-enabled': remotePrefs.enabled ? 'true' : 'false',
      'data-dsh-prompt-remote-state': remoteListState,
      'data-dsh-prompt-remote-orient': remoteView.orientation,
      'data-dsh-prompt-remote-size': String((remotePrefs as any).size),
      'data-dsh-prompt-remote-orientation-pref': String(remotePref),
    }, [
      useInput ? h(DraftTap, { key: 'dsh-prompt-draft-tap', useInput }) : null,
      // 头栏已删（2026-09-29 用户拍板：不要标题栏），面板顶边即网格。
      h('div', { style: remoteGridStyle, 'data-dsh-prompt-remote-grid': '1' }, remoteSlots),
      remoteSearchOpen ? h('div', { style: remoteSearchRowStyle }, [
        h('input', {
          style: remoteSearchInputStyle, placeholder: t('searchPh'), value: remoteQ,
          'data-dsh-prompt-remote-search-input': '1',
          onChange: (e: any) => { remoteQState[1](e.target.value); remotePageState[1](0); refresh() },
          onFocus: () => { remoteFocusState[1](true); if (compact) setHoverCloseSuppressed(true) },
          onBlur: () => { remoteFocusState[1](false); if (compact && !remoteComposing && !modal) setHoverCloseSuppressed(false); maybeCloseAfterSuppress(!!modal || remoteComposing || searchFocused || composing) },
          onCompositionStart: () => { remoteCompState[1](true); if (compact) setHoverCloseSuppressed(true) },
          onCompositionEnd: (e: any) => {
            remoteCompState[1](false)
            try { const v = e && e.target && typeof e.target.value === 'string' ? e.target.value : null; if (v !== null) { remoteQState[1](v); remotePageState[1](0) } } catch (err) { /* ignore */ }
            if (compact && !modal && !remoteSearchFocused) setHoverCloseSuppressed(false)
            maybeCloseAfterSuppress(!!modal || remoteSearchFocused || searchFocused || composing)
          },
        }),
      ]) : null,
      h('div', { style: remoteBarStyle }, [
        h('div', { style: remoteActionsStyle }, [
          h('button', {
            key: 'remote-add', style: remoteAddStyle,
            'data-dsh-prompt-remote-add': '1',
            // #141：文本位铬（＋ 走词表；en 下是半角 '+'）；title/aria 是 add（已本地化）
            'data-dsh-prompt-chrome': 'plusGlyph',
            title: t('add'),
            'aria-label': t('add'),
            onMouseDown: keepComposerFocus,
            onClick: () => { modalState[1]({ kind: 'add' }) },
          }, t('plusGlyph') + ' ' + t('addShort')),
          h('button', {
            key: 'remote-search', style: remoteBtnStyle(true),
            'data-dsh-prompt-remote-search': '1',
            'aria-pressed': remoteSearchOpen ? 'true' : 'false',
            title: t('searchPh'),
            'aria-label': t('searchPh'),
            onMouseDown: keepComposerFocus,
            onClick: remoteSearchToggle,
          }, h('svg', {
            width: '1.25em', height: '1.25em', viewBox: '0 0 24 24', fill: 'none',
            stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round',
            'aria-hidden': 'true', style: { flex: 'none', display: 'block' },
          }, [
            h('circle', { key: 'c', cx: 11, cy: 11, r: 6 }),
            h('line', { key: 'l', x1: 15.5, y1: 15.5, x2: 20, y2: 20 }),
          ])),
          // #165 需求 5：大列表底栏也有屏蔽钮（同一全局开关、同一幽灵态；钩子与小列表那枚相同）。
          hideToggleNode('remote-hide'),
          // 翻页一对相邻（2026-09-29 用户拍板：上一页紧贴下一页左侧），纯图标键、单行不换行。
          h('button', {
            key: 'remote-prev', style: remoteBtnStyle(remoteView.bottomBar.hasPrev),
            disabled: !remoteView.bottomBar.hasPrev,
            'data-dsh-prompt-remote-prev': '1',
            // #141：铬钩子（键名与值先定死，138 门禁扫这一面）；翻页文案与全屏挑选器同键 pickerPrev
            'data-dsh-prompt-chrome': 'pickerPrev',
            'data-dsh-prompt-chrome-kind': 'title aria-label',
            title: t('pickerPrev'),
            'aria-label': t('pickerPrev'),
            onMouseDown: keepComposerFocus,
            onClick: () => { if (remoteView.bottomBar.hasPrev) { remotePageState[1](remoteView.page - 1); refresh() } },
          }, h('svg', {
            width: '1.25em', height: '1.25em', viewBox: '0 0 24 24', fill: 'currentColor',
            'aria-hidden': 'true', style: { flex: 'none', display: 'block' },
          }, [
            h('polygon', { key: 'p', points: '16,4 6,12 16,20' }),
          ])),
          h('button', {
            key: 'remote-next', style: remoteBtnStyle(remoteView.bottomBar.hasNext),
            disabled: !remoteView.bottomBar.hasNext,
            'data-dsh-prompt-remote-next': '1',
            'data-dsh-prompt-chrome': 'pickerNext',
            'data-dsh-prompt-chrome-kind': 'title aria-label',
            title: t('pickerNext'),
            'aria-label': t('pickerNext'),
            onMouseDown: keepComposerFocus,
            onClick: () => { if (remoteView.bottomBar.hasNext) { remotePageState[1](remoteView.page + 1); refresh() } },
          }, h('svg', {
            width: '1.25em', height: '1.25em', viewBox: '0 0 24 24', fill: 'currentColor',
            'aria-hidden': 'true', style: { flex: 'none', display: 'block' },
          }, [
            h('polygon', { key: 'p', points: '8,4 18,12 8,20' }),
          ])),
          h('span', { key: 'remote-page', style: { ...remoteMetaStyle, alignSelf: 'center', flex: 'none' }, 'data-dsh-prompt-remote-page': '1' }, remoteView.bottomBar.pageText),
          h('button', {
            key: 'remote-close', style: { ...remoteCloseStyle, alignSelf: 'center' }, title: t('close'),
            'data-dsh-prompt-remote-close': '1',
            onMouseDown: keepComposerFocus,
            onClick: () => setPanelOpen(false),
          }, '×'),
        ]),
      ]),
      modalNode,
    ])
  }
  // REMOTE-BIG-LIST-END

  // ── 组装 ──
  // #70 P6a 整行单选互斥（悬浮/设置共用同一顶部）：[全部][预制][自定义]+行动词同行，所有 pill 同属 selected 单选互斥；
  // 点已选项回 null（toggle）；点他项直接切换（天然清他维，不存在叠加）。
  // #141：范围三钮走词表（tabAll/scopePreset/tabCustom）+ 铬钩子，另带 data-dsh-prompt-scope 报出口径身份；
  // 行动词为**用户词原文**（沿用 #70 维度纯净约定）——它不经过任何别名归一，'全部'/'预制' 这类词
  // 点了就是 matchLabel('全部')，不会变成「不过滤/仅内置」（#141 硬约束：过滤语义逐字不动）。
// 选中态存原文、比对区分大小写；normalizeKey 仅用于范围/去留/存量键。
  // #165：屏蔽中 ① 预制钮不渲染 ② 预置独占词（只在内置里出现过的词）不出云；
  // 自定义词不受影响（跨内置自建的词只要自定义里有就保留）。customWordSet 见上（回落判据共用同一份）。
  const cloudWords = actionCloudLabels().filter((c) => !customWordSet || customWordSet.has(c))
  const cloudNodes = h('div', { style: cloudRowStyle, 'data-dsh-prompt-cloud': '1' }, [
    h('button', {
      key: 'scope-all', style: cloudBtn(isNoFilter(effSelected)),
      'data-dsh-prompt-scope': SCOPE_ALL, 'data-dsh-prompt-chrome': 'tabAll',
      onClick: () => { selectedState[1](toggleScope(selected, SCOPE_ALL)); refresh() },
    }, t('tabAll')),
    hide ? null : h('button', {
      key: 'scope-preset', style: cloudBtn(selectionActive(selected, SCOPE_PRESET)),
      'data-dsh-prompt-scope': SCOPE_PRESET, 'data-dsh-prompt-chrome': 'scopePreset',
      onClick: () => { selectedState[1](toggleScope(selected, SCOPE_PRESET)); refresh() },
    }, t('scopePreset')),
    h('button', {
      key: 'scope-custom', style: cloudBtn(selectionActive(selected, SCOPE_CUSTOM)),
      'data-dsh-prompt-scope': SCOPE_CUSTOM, 'data-dsh-prompt-chrome': 'tabCustom',
      onClick: () => { selectedState[1](toggleScope(selected, SCOPE_CUSTOM)); refresh() },
    }, t('tabCustom')),
    ...cloudWords.map((c) =>
      // #145：云行动词显示预制词英译（en 下 Decompose/Verify/…），**身份仍是原文 c** —— 点选即 matchLabel(c)，
      // 过滤语义与 zh 逐字不动；用户词不在词表内，原样显示。
      h('button', { key: c, style: cloudBtn(wordActive(effSelected, c)), onClick: () => { selectedState[1](toggleWord(selected, c)); refresh() } }, displayWord(c, lang)),
    ),
  ])
  const rows = sorted.map((x) => {
    const pinned = isPinned(x.id)
    const custom = !x.builtin
    // #158 名字染色：读侧权威 inkColorOf（带外/非法/缺键都回 undefined＝「未选颜色」）。
    // undefined ⇒ 名字颜色与属性钩子都不动，与今天逐字节一致（地图 Destination 的硬约束）。
    const ink = inkColorOf(x)
    // #162 描边：颜色之上再问一句「要不要描边」（缺键＝开；未选颜色时恒不加钩子）
    const tint = ink !== undefined && inkOutlineOf(x)
    const acts = custom
      ? h('span', { style: actStyle, 'data-dsh-prompt-act': '1' }, [
          h('button', { style: actBtn(), onClick: (e: any) => handleEdit(e, x) }, t('edit')),
          h('button', { style: actBtn(true), onClick: (e: any) => handleDel(e, x) }, t('del')),
        ])
      : h('span', { style: actStyle, 'data-dsh-prompt-act': '1' }, [
          h('button', { style: actBtn(), onClick: (e: any) => handleCopy(e, x.id) }, t('copy')),
        ])
    // #88 三态优先级：pressed（按下/长按统一）> hover（含键盘进焦）> 复制高亮；常态 transparent。
    const isPressed = pressedId === x.id
    const isHover = hoverId === x.id
    const itemBg = isPressed ? ROW_PRESSED_BG : isHover ? ROW_HOVER_BG : highlightId === x.id ? ROW_HOVER_BG : undefined
    const itemOutline = isPressed ? '1px solid var(--dsw-alias-border-l1)' : undefined
    // 简介 = body 第一个非空行（一句话），标题之后跟随 —— 单行显示
    // #178：正文以空行开头时顺延到下一个非空行，不出空简介。
    const intro = firstLineIntro(x.body)
    const isExpanded = expanded.has(x.id)
    const fullText = isExpanded ? h('div', {
      key: 'body', style: fullTextStyle, tabIndex: 0, 'data-dsh-prompt-full-text': x.id,
      onClick: (e: any) => e.stopPropagation(),
      ref: (el: HTMLElement | null) => {
        // 紧凑列表默认滚到底部，末行展开时要把新增的正文滚进视口。
        if (!el || revealPreview.current !== x.id) return
        revealPreview.current = null
        el.scrollIntoView?.({ block: 'nearest' })
      },
    }, stripCursorMarkers(x.body).text) : null
    const expandProps = {
      type: 'button', 'aria-expanded': isExpanded, 'aria-label': x.name + ' · ' + t('rowExpandHint'),
      'data-dsh-prompt-expand': x.id, title: t('rowExpandHint'),
      onClick: (e: any) => { e.stopPropagation(); toggleExpanded(x.id) },
    }
    // #71 行内用量徽标：读 store 现有缓存（排序语义不动，只读展示）
    const usageN = (loadUsage()[x.id] || 0)
    // #141：用量 title 走词表（{n} 占位；与 remoteEffectiveNow 同法）
    const usageTitle = t('usageTitle').replace('{n}', String(usageN))
    const usageStyle: any = { flex: 'none', fontSize: '0.75em', color: 'var(--dsw-alias-label-tertiary)', minWidth: '4ch', textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontFeatureSettings: '"tnum"', whiteSpace: 'nowrap' }
    // 紧凑（⚡Prompt 浮层）：单行 —— 图钉 + 标题 + 简介 + 操作横排，不再占两行
    if (compact) {
      // #61 保焦（宿主 input.left 自家按钮同款 keepFocus）：mousedown 默认行为会把焦点从
      // 作曲家抢走；preventDefault 只拦焦点转移，click 照常触发；焦点已在面板搜索框/编辑器内
      // 时不抢（见 keepComposerFocus）；键盘操作无 mousedown，不受影响。
      // #88：保焦与 pressed 合一（先保焦再置 pressed）；hover/pressed 经 Pointer+Mouse 双轨统一，长按即保持 pressed，不另起计时器。
      const rowInteract = {
        onMouseEnter: () => hoverState[1](x.id),
        onMouseLeave: () => { hoverState[1](null); pressedState[1]((cur: string | null) => (cur === x.id ? null : cur)) },
        onMouseDown: (e: any) => { keepComposerFocus(e); pressedState[1](x.id) },
        onMouseUp: () => pressedState[1](null),
        onPointerDown: () => pressedState[1](x.id),
        onPointerUp: () => pressedState[1](null),
        onPointerCancel: () => pressedState[1](null),
        onFocus: () => hoverState[1](x.id),
        onBlur: () => hoverState[1](null),
      }
      const row = h('div', { key: x.id, style: { ...itemStyle, background: itemBg, outline: itemOutline, minWidth: 0 }, 'data-dsh-prompt-id': x.id, 'data-dsh-prompt-row-role': 'insert', 'data-dsh-prompt-row-name': displayLabelString(x, lang), 'data-dsh-prompt-row-labels': templateLabels(x).join(','), 'data-dsh-prompt-row-preview': intro, 'data-dsh-prompt-chrome': 'insertHint', 'data-dsh-prompt-chrome-kind': 'title', ...rowInteract, onClick: () => handlePick(x), title: displayLabelString(x, lang) + ' · ' + t('insertHint') }, [
        h('button', { style: pinStyle(pinned), title: t('pin'), 'data-dsh-prompt-pin': '1', onClick: (e: any) => handlePin(e, x) }, [
          h('svg', { width: 14, height: 14, viewBox: '0 0 24 24', fill: pinned ? 'var(--dsw-specific-accent,#f0a45c)' : 'none', stroke: pinned ? 'var(--dsw-specific-accent,#f0a45c)' : dim, strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', style: { display: 'block' } }, [
            h('path', { d: 'M12 17v5' }),
            h('path', { d: 'M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1z' }),
          ]),
        ]),
        // #71 用量徽标：行最右（操作按钮之后、最末尾），样式不变
        // #158：1px 外环在裁切盒（本行内层，overflow:hidden）的 padding box 上会被切平 ⇒ 上色时给 2px 纵向余量、
        // 同量负 margin 抵消（margin 盒不变，多出的 1px 环落在行根自己的 3px padding 里）。未上色的行一字不动。
        // #176：同一个环的**左缘**也压在裁切线上 —— 名字是本裁切盒的第一个子节点，字形左边界离文字原点不到 1px 时
        // 环的左半圈被削掉（每行第一个字看着「少了几个像素点」）⇒ 横向照纵向的配方补 2px 内边距 + 同量负 margin：
        // 文字不位移、盒的外框尺寸不变（margin 盒抵消），环的左半圈回到裁切矩形内。
        // 补 2px 而不是 1px：环宽 1px，1px 恰好等于环宽时环的外缘正压裁切线，子像素栅格化下 AA 外溢会被削掉一截
        // （实测拉丁首名 @150% 只保住 50%）；2px 留 1px 富余后各档各主题均 100%。
        // 依据：research/ink-ring-horizontal-clip/findings.md（修前 100% 缩放保留 0%、175% 保留 52% ⇒ 修后各档 100%）。
        h('span', { style: { flex: 1, minWidth: 0, display: 'flex', alignItems: 'baseline', gap: 6, overflow: 'hidden', ...(ink ? { paddingBlock: 2, marginBlock: -2, paddingInline: 2, marginInline: -2 } : {}) } }, [
          h('span', { style: { flex: 'none', fontSize: '0.95em', color: ink || base, fontWeight: 600, whiteSpace: 'nowrap' }, ...(tint ? { [INK_TINT_ATTR]: '' } : {}) }, x.name),
          h('span', { style: { flex: '0 1 auto', minWidth: 0, fontSize: '0.8em', color: muted, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }, ...(templateLabels(x).indexOf(LABEL_FALLBACK) >= 0 ? { 'data-dsh-prompt-chrome': 'labelFallback' } : {}) }, displayLabelString(x, lang)),
          h('span', { style: { flex: '1 1 auto', minWidth: 0, fontSize: '0.85em', color: dim, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } }, intro),
        ]),
        h('span', { style: actStyle }, [
          h('button', { ...expandProps, style: { ...actBtn(), color: muted } }, t(isExpanded ? 'hideFullText' : 'showFullText')),
          acts,
        ]),
        // #71 用量徽标：行最右（操作按钮之后、最末尾），样式不变
        h('span', { style: usageStyle, 'data-dsh-prompt-chrome': 'usageTitle', 'data-dsh-prompt-chrome-kind': 'title', title: usageTitle }, String(usageN)),
      ])
      return h(react.Fragment, { key: x.id }, row, fullText)
    }
    // 设置页（纯管理面，#61）：点击行只切换全文显隐，不涨用量、不触发插入、不关窗。
    // 管理仍只走行内图钉/编辑/删除/复制按钮（其 onClick 已 stopPropagation，故不触发折叠）。
    // #74 行默认折叠：简介节点不渲染，单行只显示图钉 + 用量徽标 + 名称 + 标签 + 操作。
    // #141：折叠提示走词表；' · ' 分隔符留在调用方（数据词在前、铬在后，title 是二者拼接的属性位）
    return h('div', { key: x.id, style: { ...itemStyle, cursor: 'pointer', background: itemBg }, 'data-dsh-prompt-id': x.id, 'data-dsh-prompt-row-role': 'settings', 'data-dsh-prompt-row-name': displayLabelString(x, lang), 'data-dsh-prompt-row-labels': templateLabels(x).join(','), 'data-dsh-prompt-row-preview': intro, 'data-dsh-prompt-chrome': 'rowExpandHint', 'data-dsh-prompt-chrome-kind': 'title', title: displayLabelString(x, lang) + ' · ' + t('rowExpandHint'), 'aria-expanded': expanded.has(x.id) ? 'true' : 'false', onClick: () => toggleExpanded(x.id) }, [
      h('div', { style: { flex: 'none', paddingTop: 2 } }, [
        h('button', { style: pinStyle(pinned), title: t('pin'), 'data-dsh-prompt-pin': '1', onClick: (e: any) => handlePin(e, x) }, [
          // 图钉（置顶语义）：置顶=橙色实心，未置顶=描边
          h('svg', { width: 14, height: 14, viewBox: '0 0 24 24', fill: pinned ? 'var(--dsw-specific-accent,#f0a45c)' : 'none', stroke: pinned ? 'var(--dsw-specific-accent,#f0a45c)' : dim, strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', style: { display: 'block' } }, [
            h('path', { d: 'M12 17v5' }),
            h('path', { d: 'M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1z' }),
          ]),
        ]),
      ]),
      h('div', { style: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1, overflow: 'hidden' } }, [
        // #158：nmStyle 自身与这一行都是裁切盒 ⇒ 上色时两处各给 2px 纵向余量（负 margin 抵消，行高预算不动）。
        // #176：横向同理，两处裁切盒都要补 2px 横向余量（内边距 + 同量负 margin ⇒ 文字不位移、外框不变）。
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, overflow: 'hidden', ...(ink ? { paddingBlock: 2, marginBlock: -2, paddingInline: 2, marginInline: -2 } : {}) } }, [
          h('button', { ...expandProps, style: { ...pinStyle(false), color: muted, fontSize: '0.85em' } }, isExpanded ? '▾' : '▸'),
          h('span', { style: ink ? { ...nmStyle, color: ink, paddingBlock: 2, marginBlock: -2, paddingInline: 2, marginInline: -2 } : nmStyle, ...(tint ? { [INK_TINT_ATTR]: '' } : {}) }, x.name),
          h('span', { style: tagStyle, ...(templateLabels(x).indexOf(LABEL_FALLBACK) >= 0 ? { 'data-dsh-prompt-chrome': 'labelFallback' } : {}) }, displayLabelString(x, lang)),
        ]),
        fullText,
      ]),
      h('div', { style: { flex: 'none', display: 'flex', alignItems: 'center', gap: 4, paddingTop: 2 } }, [acts]),
      // #71 用量徽标（设置页）：行最右（操作按钮之后、最末尾）；paddingTop 与图钉一致，与标题首行对齐，样式不变
      h('span', { style: { ...usageStyle, paddingTop: 2 }, 'data-dsh-prompt-chrome': 'usageTitle', 'data-dsh-prompt-chrome-kind': 'title', title: usageTitle }, String(usageN)),
    ])
  })
  const listNode = rows.length > 0
    ? h('div', { ref: compact ? listRef : null, 'data-dsh-prompt-list': compact ? '1' : undefined, 'data-dsh-prompt-panel-surface': 'list', style: listStyle }, rows)
    // #150：紧凑浮层空态 = 一行提示的自然高度（#149 的 5 行下限已按用户口径删除）；设置页维持原高度，一字不动。
    : h('div', {
      'data-dsh-prompt-list': compact ? '1' : undefined,
      'data-dsh-prompt-panel-surface': 'list',
      style: {
        ...(compact ? {} : { height: 360 }),
        display: 'flex', alignItems: 'center', justifyContent: 'center', color: dim, fontSize: '0.92em', padding: '2px 2px 8px',
      },
    }, t('noMatch'))

  const footer = null

  // #149 搜索框（两面共用同一节点）：紧凑浮层下沉到底栏 ② 位（tab 行之下、动作行之上），设置页仍在头行之下。
  // #34 IME 语义一字不动：聚焦/组词期抑制 hover 关窗（含取消已挂起的 150ms 计时，见 setHoverCloseSuppressed）。
  const searchNode = showList ? h('input', {
    style: compact ? searchStyleCompact : searchStyle, placeholder: t('searchPh'), value: q, onChange: (e: any) => qState[1](e.target.value),
    'data-dsh-prompt-search': '1',
    onFocus: () => { focusState[1](true); if (compact) setHoverCloseSuppressed(true) },
    onBlur: () => { focusState[1](false); if (compact && !composing && !modal) setHoverCloseSuppressed(false); maybeCloseAfterSuppress(!!modal || composing || remoteSearchFocused || remoteComposing) },
    onCompositionStart: () => { compState[1](true); if (compact) setHoverCloseSuppressed(true) },
    onCompositionEnd: (e: any) => {
      compState[1](false)
      try { const v = e && e.target && typeof e.target.value === 'string' ? e.target.value : null; if (v !== null) qState[1](v) } catch (err) { /* ignore */ }
      if (compact && !modal && !searchFocused) setHoverCloseSuppressed(false)
      maybeCloseAfterSuppress(!!modal || searchFocused || remoteSearchFocused || remoteComposing)
    },
  }) : null

  // #150 紧凑浮层底栏：① tab 行（cloudNodes 原样下沉）② **合并行** ——
  // 左起：搜索框（弹性，唯一输入口）→ 当前视图条数 → ＋新增（开新增弹窗）→ 设置入口 → ×（关闭）。
  // 合并的依据：行宽 544 里固定内容只有约 183px（搜索框能拿到 ~361px），本来就不需要两行；
  // 同时删掉两处冗余 ——「预制 n · 自定义 m」与正上方 tab 标签重复（改为当前视图条数，完整分解放 title/aria），
  // 「设置 →」只是导航前缀（全称进 title/aria，显示用短形）。flex:none 垫底：面板高度怎么变都不抖。
  const countsText = t('presetCount') + ' ' + presetCount + ' · ' + t('customCount') + ' ' + customCount
  const barNode = h('div', {
    key: 'dsh-prompt-bar', 'data-dsh-prompt-bar': '1', 'data-dsh-prompt-panel-surface': 'bar',
    style: { flex: 'none', display: 'flex', flexDirection: 'column', borderTop: line },
  }, [
    cloudNodes,
    h('div', { key: 'bar-row', 'data-dsh-prompt-row': '1', style: { display: 'flex', alignItems: 'center', gap: 6, padding: '6px 8px 4px', flexWrap: 'nowrap' } }, [
      searchNode,
      h('span', {
        key: 'counts', 'data-dsh-prompt-counts': '1', title: countsText, 'aria-label': countsText,
        style: { fontSize: '0.85em', color: dim, whiteSpace: 'nowrap', flex: 'none' },
      }, String(rows.length)),
      h('button', {
        key: 'add', 'data-dsh-prompt-chrome': 'plusGlyph', title: t('add'),
        // #116 跟进同款：padding/圆角 em 化 + nowrap 锁单行 + flex:none 不被压窄（与设置页折叠卡那枚同形）。
        // #167 同形同修：height:auto + 纵向 padding em 化（1x 总高与旧 26px 一致，之后同比放大）。
        style: { ...addBtn, width: 'auto', height: 'auto', padding: '0.51em 0.93em', borderRadius: '0.54em', fontSize: '0.92em', whiteSpace: 'nowrap', flex: 'none' },
        onClick: () => modalState[1]({ kind: 'add' }),
      }, t('plusGlyph') + ' ' + t('addShort')),
      hideToggleNode('hide'),
      // #179 触发方式：紧挨「展示预制模板」右侧的同款状态式胶囊（悬浮模式写「当前：悬浮触发」、
      // 点击模式写「当前：点击触发」，去向只在 title/aria）。与设置页那一行读同一全局位，点哪边都同时翻两处。
      h(TriggerModeButton, { key: 'trigger', hover: loadHoverTrigger(), lang }),
      h('button', {
        key: 'go-settings',
        style: { ...footLink, whiteSpace: 'nowrap', textAlign: 'right', flex: 'none' }, 'data-dsh-prompt-chrome': 'goSettings',
        // #190：导航状态与失败原因（契约钩子，见 docs/real/hooks.md）。失败原因取值由 index.ts 的
        // goSettings 兜底路径给出：no-document / no-trigger / timeout / exception / no-handler。
        'data-dsh-prompt-go-settings-state': goNav.phase,
        'data-dsh-prompt-go-settings-error': goNav.phase === 'failed' ? goNav.error : undefined,
        // #150：显示用短形（模板管理），全称留在 title/aria —— 「设置 →」是导航前缀，不承载语义。
        title: goHint ? t('goSettingsFail') : t('goSettings'),
        'aria-label': goHint ? t('goSettingsFail') : t('goSettings'),
        // #149 B：宿主设置弹窗只能靠 DOM 兜底打开（异步），失败必须可见 ——
        // 跳成功才收面板；跳不动就在原位换成提示（4 秒后复原），不再"先关面板、然后什么都没发生"。
        onClick: () => {
          goNavState[1]({ phase: 'navigating', error: '' })
          emitGoSettings((ok: boolean, error?: string) => {
            if (ok) { goNavState[1]({ phase: 'ok', error: '' }); setPanelOpen(false); return }
            goNavState[1]({ phase: 'failed', error: error || 'unknown' })
            goHintState[1](true)
            try { setTimeout(() => goHintState[1](false), 4000) } catch (e) { /* ignore */ }
          })
        },
      }, goHint ? t('goSettingsFail') : t('goSettingsShort')),
      h('button', { key: 'close', style: { ...closeBtn, flex: 'none' }, title: t('close'), 'aria-label': t('close'), 'data-dsh-prompt-close': '1', onMouseDown: keepComposerFocus, onClick: () => setPanelOpen(false) }, '×'),
    ]),
  ])
  const compactBar = compact ? barNode : null

  // 浮层根节点 hover 接管：鼠标进列表 → 取消关窗；离开列表 → 延迟关窗（仅紧凑浮层有 hover 开合语义）
  // #14：弹窗打开时禁止触发关窗（本地防御 + 全局 gate 双保险，输入时微移动/焦点变化不丢弹窗）
  const rootHover = compact ? { onMouseEnter: () => cancelPanelClose(), onMouseLeave: () => { if (modal || searchFocused || composing) return; schedulePanelClose(150) } } : null
  return h('div', { ref: rootRef, style: panelStyle, ...rootHover },
    // #149：紧凑浮层 = 列表在上、底栏垫底（高度自适应，见 listStyle 与 panelStyle.maxHeight）；
    // 设置页那一支原样。
    compact ? [
      // #61 真修复：render 内订阅输入桥（DraftTap，无桥的设置页不挂载）
      useInput ? h(DraftTap, { key: 'dsh-prompt-draft-tap', useInput }) : null,
      showList ? listNode : null,
      compactBar,
      modalNode,
    ] : [
      // #61 真修复：render 内订阅输入桥（DraftTap，无桥的设置页不挂载）
      useInput ? h(DraftTap, { key: 'dsh-prompt-draft-tap', useInput }) : null,
    h('div', {
      // #77：可折叠时整行就是开关（cursor / aria-expanded / title / role 四条可点线索齐）；
      // 折叠状态只在组件局部 useState 里，不进 store、不落 localStorage。
      // 收起态**不留底部分隔线**：下面什么都没有，一条孤线会让这一行看着像被截断的卡片。
      style: collapsible
        ? { ...headStyle, cursor: 'pointer', borderBottom: showList ? line : 'none' }
        : headStyle,
      ...(collapsible ? {
        role: 'button',
        tabIndex: 0,
        'aria-expanded': showList ? 'true' : 'false',
        title: t('templatesToggleHint'),
        'data-dsh-prompt-templates-toggle': '',
        onClick: () => listOpenState[1](!listOpen),
        onKeyDown: (e: any) => {
          if (!e) return
          if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
            if (typeof e.preventDefault === 'function') e.preventDefault()
            listOpenState[1](!listOpen)
          }
        },
      } : null),
    }, [
      h(PromptMark, { size: 15 }),
      h('span', { style: titleStyle }, t('panelTitle')),
      // 收起态这一行就是全部信息：预制 / 自定义条数（与悬浮面板头行同式同键）。
      // #167：整块 nowrap + flex:none（短串 1x 无视觉差，高档整块换到下一行，不在内部压成竖排再与标题重叠）。
      h('span', { style: { fontSize: '0.85em', color: dim, marginLeft: 6, whiteSpace: 'nowrap', flex: 'none' } }, t('presetCount') + ' ' + presetCount + ' · ' + t('customCount') + ' ' + customCount),
      // #167：垫片 minWidth:0（空 div，1x 无差，高档先压到 0 再触发头行换行）。
      h('div', { style: { flex: 1, minWidth: 0 } }),
      h('button', {
        // #116跟进：背景跟着字走——padding/圆角全 em 化（1x 下与旧 12px/7px 视觉一致：0.93em≈12px、0.54em≈7px，均按按钮自身 0.92em 锚算）。
        // 高档挤压防换行：nowrap 锁单行（'＋ 新增'中间空格可断行是祸根）＋flex:none 不参与头行收缩（内容多宽就多宽，绝不被压窄）。
        // #167：高度内容自适应——height:auto + 纵向 padding em 化（内容 0.92em + 上下各 0.51em ≈ 旧 26px 内容高，1x 总高一致，之后同比放大；修前钉死 26px 直接卡住背景上下沿）。
        style: { ...addBtn, width: 'auto', height: 'auto', padding: '0.51em 0.93em', borderRadius: '0.54em', fontSize: '0.92em', whiteSpace: 'nowrap', flex: 'none' },
        // #141：文本位铬（＋ 走词表）；title 是 add（已本地化）
        'data-dsh-prompt-chrome': 'plusGlyph', title: t('add'),
        // 收起态也留着「新增」：点它只开新增弹窗，**不**顺手把列表展开（stopPropagation）。
        onClick: (e: any) => {
          if (e && typeof e.stopPropagation === 'function') e.stopPropagation()
          modalState[1]({ kind: 'add' })
        },
      }, t('plusGlyph') + ' ' + t('addShort')),
      // 展开箭头放在**整行最右**（卡片级 disclosure 的常规位置）：它不再夹在摘要与按钮之间，
      // 而是与右上角那枚 ✕ / 图标同一列逻辑 —— 一眼看出「这张卡可以展开」。
      collapsible
        ? h('span', {
          key: 'caret', 'aria-hidden': 'true',
          style: {
            fontSize: '1em', color: dim, marginLeft: 8, flex: 'none', display: 'inline-block',
            transform: showList ? 'rotate(90deg)' : 'none',
          },
        }, '›')
        : null,
    ]),
    showList ? cloudNodes : null,
    searchNode,
    showList ? listNode : null,
    footer,
    modalNode,
  ])
}

/** 面板 → 设置页跳转（宿主 settings 路由：由 index.ts 注册）。
 *  #149：跳转是异步 DOM 兜底，失败要能报出来 —— 可选 done(ok) 回调；
 *  旧调用方（remote.openRemoteSettings / globalThis.__dshPromptGoSettings）不传回调，行为不变。
 *  #190：done 追加第二个参数 error（失败原因码，供 data-dsh-prompt-go-settings-error）；旧回调
 *  `(ok) => …` 语法上完全兼容（多传一个实参不影响只声明一个形参的函数）。 */
let goSettingsHandler: ((done?: (ok: boolean, error?: string) => void) => void) | null = null
export function setGoSettingsHandler(fn: ((done?: (ok: boolean, error?: string) => void) => void) | null): void { goSettingsHandler = fn }
function emitGoSettings(done?: (ok: boolean, error?: string) => void): void {
  const fn = goSettingsHandler
  if (!fn) { if (done) { try { done(false, 'no-handler') } catch (e) { /* ignore */ } } return }
  try { fn(done) } catch (e) { if (done) { try { done(false, 'exception') } catch (err) { /* ignore */ } } }
}

export function getPresetList(): PromptTemplate[] { return PRESET_TEMPLATES }
export function getPreset(id: string): PromptTemplate | undefined { return getPresetById(id) }

/** 点击瞬间现场探针（#61 真机仍覆盖：draftChars 全 0，字活在 textarea/store 之外）。
 * 只记 DOM 计数与桥形状，不记任何正文；位图顺序冻结（见 pick.probe 的 guard）。 */
const PICK_ACT_NAMES = ['setDraft', 'insert', 'insertText', 'appendText', 'setValue', 'setText', 'focus', 'clear']
function pickProbe(useInput: any, inputActions: any): void {
  try {
    let textareas = -1
    let activeKind = 'none'
    let editables = -1
    try {
      if (typeof document !== 'undefined') {
        if (document.querySelectorAll) {
          textareas = document.querySelectorAll('textarea').length
          editables = document.querySelectorAll('[contenteditable="true"]').length
        }
        const ae = (document as any).activeElement
        activeKind = (ae && ae.tagName) || 'none'
      }
    } catch (e) { /* ignore */ }
    let storeChars = tapSeen ? tapDraft.length : -1
    let hasSub = 0
    try {
      // 真机实证：useInput 是裸 selector hook，无 getState 也无 subscribe（renderer 现場合成，
      // 只能 render 内调用）。这里只做形状记录，不断言。
      if (useInput && typeof useInput.subscribe === 'function') hasSub = 1
    } catch (e) { /* ignore */ }
    let actMask = 0
    try {
      if (inputActions) {
        for (let i = 0; i < PICK_ACT_NAMES.length; i++) {
          try { if (typeof inputActions[PICK_ACT_NAMES[i]] === 'function') actMask |= (1 << i) } catch (e) { /* ignore */ }
        }
      }
    } catch (e) { /* ignore */ }
    logEvent('pick.probe', { textareas, activeKind, editables, storeChars, actMask, hasSub })
  } catch (e) { /* ignore */ }
}

/** 记一条日志事件。出口只有一个：日志能力装进 globalThis.__dshPromptLog 的那个实例。
 *  走槽而不是 import 的原因：本仓既有回归脚本会把客户端模块逐个转译后单独 require
 *  （scripts/.rt-tmp/*.cjs），而单文件 bundle 里也没有可用的模块内 require——槽是两边都能用的唯一机制。
 *  能力缺席时是空操作，绝不因为记日志失败而影响功能。 */
function logEvent(event: string, fields?: Record<string, unknown>): void {
  try {
    const log = (globalThis as any).__dshPromptLog
    if (log && typeof log.log === 'function') log.log(event, fields)
  } catch (e) { /* ignore */ }
}
