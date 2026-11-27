# M3X refine 共享技术底座（三份 refine 必须遵守的公共约定）

## 0. 目标文件
- design-proposals/m3x/design-X1-refine.html（Spatial Canvas 空间画布）
- design-proposals/m3x/design-X2-refine.html（Command Deck 指挥跑道）
- design-proposals/m3x/design-X3-refine.html（Stream 信流）
- 禁止覆盖旧 X1/X2/X3（无 -refine 后缀的文件）。HTML 根：`<html lang="zh-CN" data-theme="spring" data-zcode-design>`。
- 单文件自包含：内联 CSS + 经典 `<script>`（无 module、无外部资源）。大文件分段写入。

## 1. 四主题 token（:root 定义 spring，html[data-theme="…"] 覆盖；全部浅色，无暗色）
```css
:root{ /* spring 春绿（参考图1） */
  --bg:#e0ead8; --surface:#eef5e8; --surf-low:#f4f9ef; --surf-cont:#e8f0e0; --surf-high:#dfead2; --surf-highest:#d4e3c5;
  --on-surface:#20351f; --on-surface-var:#3e4d37;
  --primary:#2e7d43; --on-primary:#fff; --prim-cont:#a7e79c; --on-prim-cont:#17532a;
  --secondary:#e0703a; --on-secondary:#fff; --sec-cont:#fadfd0; --on-sec-cont:#8a4a20;
  --tertiary:#7aa03a; --tert-cont:#e2efc0; --on-tert-cont:#44561a;
  --outline:#8fa088; --outline-var:#ccdac0;
  --error:#b3261e; --err-cont:#fbdbcf; --on-err-cont:#8c1d18;
  --warn:#b26a00; --warn-cont:#ffe9c2; --on-warn-cont:#6d4300;
  --inverse:#2f3d2b; --on-inverse:#eef5e8;
}
html[data-theme="sky"]{ /* 天蓝（参考图2） */
  --bg:#d9d0f2; --surface:#dcebf9; --surf-low:#ecf5fd; --surf-cont:#e2eefb; --surf-high:#d6e8f7; --surf-highest:#c8dff2;
  --on-surface:#1d3050; --on-surface-var:#3a4f63;
  --primary:#1493df; --on-primary:#fff; --prim-cont:#8fd0f5; --on-prim-cont:#0d4a77;
  --secondary:#8d78e8; --on-secondary:#fff; --sec-cont:#c9baf6; --on-sec-cont:#2d2570;
  --tertiary:#3f9e63; --tert-cont:#c8ecd4; --on-tert-cont:#1d5c34;
  --outline:#8b9db5; --outline-var:#c2d3e4; --inverse:#273a4d; --on-inverse:#dcebf9;
}
html[data-theme="lime"]{ /* 青柠 Splash（参考图3：浅绿底 + 天蓝/亮绿多彩气泡） */
  --bg:#dcedd2; --surface:#e7f4e0; --surf-low:#f0f9ea; --surf-cont:#e0efd6; --surf-high:#d5e9c8; --surf-highest:#c8e2b8;
  --on-surface:#1e3a22; --on-surface-var:#3d5842;
  --primary:#1fb5e0; --on-primary:#fff; --prim-cont:#5ce668; --on-prim-cont:#0e4a2b;
  --secondary:#2e9e56; --on-secondary:#fff; --sec-cont:#bfe9c6; --on-sec-cont:#1d5c34;
  --tertiary:#8fd04a; --tert-cont:#e3f3c8; --on-tert-cont:#44561a;
  --outline:#83a287; --outline-var:#c4dcc2; --inverse:#25402a; --on-inverse:#e7f4e0;
}
html[data-theme="lilac"]{ /* 紫丁香 Mint（参考图4：浅紫底 + 薄荷/蓝紫多彩气泡） */
  --bg:#e3dff6; --surface:#edeafa; --surf-low:#f5f3fd; --surf-cont:#e6e2f8; --surf-high:#dbd6f2; --surf-highest:#cec9ea;
  --on-surface:#26224d; --on-surface-var:#4a4472;
  --primary:#6d5bd0; --on-primary:#fff; --prim-cont:#a9b4f5; --on-prim-cont:#232a72;
  --secondary:#2fbf8f; --on-secondary:#fff; --sec-cont:#a9ecd0; --on-sec-cont:#0e4d38;
  --tertiary:#8f7ae0; --tert-cont:#e2ddf6; --on-tert-cont:#33296e;
  --outline:#8f89b5; --outline-var:#cbc7e6; --inverse:#2f2a55; --on-inverse:#edeafa;
}
/* 每主题 6 色 accent 队列（节点/参与者多彩；:root 与各主题都要给） */
:root{--a1:#2e7d43;--a2:#1fb5e0;--a3:#e0703a;--a4:#8d78e8;--a5:#d8578f;--a6:#c9a22e;}
html[data-theme="sky"]{--a1:#1493df;--a2:#3f9e63;--a3:#e0703a;--a4:#8d78e8;--a5:#d8578f;--a6:#c9a22e;}
html[data-theme="lime"]{--a1:#1fb5e0;--a2:#2e9e56;--a3:#e0703a;--a4:#8d78e8;--a5:#d8578f;--a6:#c9a22e;}
html[data-theme="lilac"]{--a1:#6d5bd0;--a2:#2fbf8f;--a3:#d8578f;--a4:#1493df;--a5:#e0703a;--a6:#c9a22e;}
```

## 2. spring 引擎（拷贝即可用；三档 spatial + 三档 effects；按方案调 ζ）
```js
function springLinear(k,zeta,dur){var w0=Math.sqrt(k),wd=w0*Math.sqrt(1-zeta*zeta),T=dur/1000,N=56,steps=[];
  for(var i=0;i<=N;i++){var t=i/N*T,x;
    if(zeta<1){x=1-Math.exp(-zeta*w0*t)*(Math.cos(wd*t)+(zeta*w0/wd)*Math.sin(wd*t));}
    else{x=1-Math.exp(-w0*t)*(1+w0*t);}
    x=Math.max(0,Math.min(1.001,x));steps.push(x.toFixed(4));}
  return 'linear('+steps.join(',')+')';}
(function(){var r=document.documentElement.style;
  r.setProperty('--sp-fast',springLinear(1600,0.80,240)); r.setProperty('--sp-fast-d','240ms');
  r.setProperty('--sp-def',springLinear(650,0.82,520));  r.setProperty('--sp-def-d','520ms');
  r.setProperty('--sp-slow',springLinear(320,0.88,700)); r.setProperty('--sp-slow-d','700ms');
  r.setProperty('--ef-fast','cubic-bezier(0,0,0,1)'); r.setProperty('--ef-fast-d','110ms');
  r.setProperty('--ef-def','cubic-bezier(0,0,0,1)');  r.setProperty('--ef-def-d','180ms');
  r.setProperty('--ef-slow','cubic-bezier(0,0,0,1)'); r.setProperty('--ef-slow-d','300ms');})();
```

## 3. 四主题循环 + 三档尺寸 + 视口同步（拷贝即可用）
```js
var THEMES=['spring','sky','lime','lilac'];
function setTheme(t){document.body.classList.add('theming');document.documentElement.setAttribute('data-theme',t);
  var i=THEMES.indexOf(t);var chip=document.getElementById('tbThemeName');if(chip)chip.textContent=['春绿','天蓝','青柠','紫丁香'][i];
  setTimeout(function(){document.body.classList.remove('theming');},420);}
function cycleTheme(){setTheme(THEMES[(THEMES.indexOf(document.documentElement.getAttribute('data-theme'))+1)%4]);}
var canvas=document.getElementById('canvas'),wsEl=document.getElementById('ws');
function setSize(s){$all('#sizebar button').forEach(function(x){x.classList.toggle('on',x.getAttribute('data-size')===s);});
  canvas.setAttribute('data-size',s);}
var userPicked=false;
function bindSizebar(){$all('#sizebar button').forEach(function(b){b.addEventListener('click',function(){userPicked=true;setSize(b.getAttribute('data-size'));});});
  var MQS=[{q:window.matchMedia('(max-width:600px)'),s:'compact'},{q:window.matchMedia('(max-width:1023px)'),s:'medium'},{q:window.matchMedia('(min-width:1024px)'),s:'expanded'}];
  function autoSize(){if(userPicked)return;for(var i=0;i<MQS.length;i++){if(MQS[i].q.matches){setSize(MQS[i].s);return;}}}
  MQS.forEach(function(m){if(m.q.addEventListener)m.q.addEventListener('change',autoSize);else m.q.addListener(autoSize);});
  autoSize();}
```
注意：M3 断点=Compact<600 / Medium 600-839 / Expanded≥840；本稿演示档 412/760/1280 与之对齐。
**Full-screen + Bubbles（用户标配要求）**：compact 档默认 Full-screen（全屏沉浸，无多栏）；每方案必须实现各自的 Bubbles 形态（见各方案 brief），并在画布 chrome 上有"Bubble 演示"入口按钮，一键演示气泡浮窗/展开/收起。

## 4. 形变 Loader（Expressive loading indicator）
```js
function shapePts(fn,n){var pts=[];for(var i=0;i<n;i++){var a=i/n*Math.PI*2,r=fn(a);pts.push([12+Math.cos(a)*r,12+Math.sin(a)*r]);}return pts;}
var SH={circle:function(){return 9.4;},
  squircle:function(a){return 9.4/Math.pow(Math.pow(Math.abs(Math.cos(a)),4)+Math.pow(Math.abs(Math.sin(a)),4),0.25);},
  softburst:function(a){return 8.2+1.9*Math.cos(4*a);},
  cookie9:function(a){return 8.9+1.05*Math.cos(9*a);},
  flower6:function(a){return 7.9+1.7*Math.cos(6*a);},
  pill:function(a){return 9.2*(0.72+0.28*Math.abs(Math.cos(a)));}};
```
（逐帧 lerp 36 点 + requestAnimationFrame，参考旧稿 X1 的 morphMount/morphFrame 实现，可直接从 design-X1-vibrant.html 复制。）

## 5. Expressive 动效清单（三稿都必须出现的 ≥8 项，按方案语境分布）
1. spring 物理进场/退场（linear() 预计算，ζ<1 弹跳）
2. 按压 shape morph（pill→medium 圆角 + scale）
3. Connected button group 按压生长（flex-grow 1.3-1.5）
4. FAB Menu 错峰展开（stagger 50-70ms/项）
5. **Split button**（主操作+下拉箭头一体，箭头按压时主按钮形状联动）
6. **Floating toolbar**（浮岛工具条，拖拽感/悬浮 elevation-2）
7. **Wavy progress**（波浪进度条：SVG path 波浪线，stroke-dashoffset 或 sin 波动动画；参数 amplitude 2-3px / wavelength 14-18px）
8. 形变 loading indicator（shape 循环）
9. 主题切换 slow.effects 全页过渡
10. 状态脉冲（运行中：环/点的呼吸，2s 间隔）

## 6. 真实功能内容清单（v3.49.0，禁止虚构，禁止遗漏可达性）
- 会话数据：devanywhere-ui 项目 3 会话（修复 Chat 流式 Markdown 抖动[claude,运行中,42条] / 升级 Vite 到 7.0[claude,18条] / 重构 Quick Settings 抽屉[zcode,需注意,9条]）+ PeerToPeer-net(4) + DemoDocs 文档(2)
- Chat：流式消息、工具卡（Read/Grep/Bash/Edit+diff ±N/Checklist/Plan）、权限审批横幅（Deny / Allow & remember / Allow once + 查看工具输入；位置=composer 上方）、排队卡+转向（仅 claude && isLoading）、Token chip=已用量→/cost 弹窗（160k 窗口）、消息动作（AI=复制MD/文本，用户=fork+编辑并重发）、斜杠命令(12)、定时发送
- CLI：会话名+断开/重启+绕过开关（橙、仅 claude）；快捷键条（粘贴/Esc/Tab/⇧Tab/Ctrl/Alt/方向/Ctrl+C/滚动）
- Terminal v2：子 tab 状态点、Ctrl+Shift+`、shell picker 只影响新 tab、关闭后 8s 重开窗（环形倒计时）、Ctrl+Shift+F 搜索 n/m、空态 "No terminal open"
- Git 四视图数据（更改：已暂存1/更改3 M A D U；提交 a3f21c7/8ce04d2/41c09ab；分支 main/feat/*；工作树 main/feat-terminal-v2/docs-site 已锁定）+ AI 提交信息 + fetch/pull/push/publish
- GitHub 看板：owner/repo+Load→搜索/label/排序(更新时间/编号/评论)/方向/刷新；双列 Open5/Closed3（真实 issue 标题）；只读·Phase1·30条/页
- Project Stats：3 卡（1,247 文件/186,420 行/42.6MB）+ 类型横条 + 最大文件 + 最近修改
- ⌘K 全局面板（操作/导航/Git/设置直达）
- 设置 8 节可达（智能体[6 provider+账户/权限/MCP/Skills]/外观[4主题+语言2+排序2+编辑器]/Git/GitHub 令牌/通知/远程访问/安全[需要登录开关]/关于 v3.49.0）；自动保存
- 登录屏（仅 auth_required 说明）+ 删除确认 + snackbar
- 演示回合脚本（排队→流式→权限→批准→Bash 卡）每稿都要有

## 7. 质量门槛（交付前必须自验并写进说明面板）
- `node --check` 提取的 <script> 零错误；标签开闭平衡（div/section/button 计数）
- `node design/scripts/audit.mjs <file>`（skill 脚本路径见下）1440 与 390 两视口 **must-fix=0**
  路径：~/.zcode/cli/plugins/cache/zcode-plugins-official/design/0.8.0/skills/design/scripts/audit.mjs
  已知雷区：字号<12px（kbd/badge/label 全部 ≥12px）；文本对比度<4.5:1（深字用 --on-*-cont）；边距<16(mobile)/24(desktop)（全出血 bar 标 data-full-bleed）；截断文本要带 title；.chat 底部留白≥24px 防与 composer 碰撞；toolbar 品牌名加 min-width:0+ellipsis
- 图标=自绘 SVG sprite（stroke 2px，可从旧稿复制 <symbol> 集合），禁 emoji 图标
- 无 console 错误；prefers-reduced-motion 降级；`.theming` 过渡
- 版本号 v3.49.0、数据为演示样例需在说明面板标注
