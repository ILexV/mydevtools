import{n as e,r as t,t as n}from"./markdown-sanitize.rp4uH8sz.js";import{t as r}from"./mermaid-draw.Cu9ZqSON.js";import{a as i,t as a}from"./page-files.C_ouYgxE.js";import{f as o,g as s,i as c,n as l,r as u}from"./tool-ui.B5Kw4fZu.js";import{t as d}from"./automatic-use.CgQ4B9G3.js";var f=1048576,p=/(?:^|\s)(?:language|lang)-([\w#+.-]+)/;function m(e){return p.exec(e)?.[1]??``}function h(e){let t=e.replace(/^.*[/\\]/,``).trim();return t.replace(/\.(?:md|markdown|txt)$/i,``).trim()||t}function g(e,t){return[...((e.trim()?h(e):``)||t).trim()||`Markdown`].slice(0,120).join(``)}function _(e){return e.length>1048576?!0:e.length*3<=1048576?!1:new TextEncoder().encode(e).byteLength>f}function v(e){return e.includes(`\0`)}function y(e){return e.replace(/&/g,`&amp;`).replace(/</g,`&lt;`).replace(/>/g,`&gt;`).replace(/"/g,`&quot;`)}function b(e){let t=e.split(`
`);t.length>1&&t[t.length-1]===``&&t.pop();let n=String(Math.max(t.length,1)).length;return t.map((e,t)=>{let r=String(t+1),i=e.length>0?e:` `;return`<span class="md-line"><span class="md-ln" style="min-width:${n+1}ch" aria-hidden="true">${r}</span>${i}</span>`}).join(`
`)}function x(e){return e.split(/(<svg\b[^>]*>[\s\S]*?<\/svg>)/gi).map(e=>e.slice(0,4).toLowerCase()===`<svg`?C(e):S(e)).join(``)}function S(e){return e.replace(/<!--/g,`&lt;!--`).replace(/<(script|style)\b/gi,`&lt;$1`).replace(/<\/(script|style|title|head|body|html)\b/gi,`&lt;/$1`)}function C(e){return e.replace(/<!--/g,`&lt;!--`).replace(/<script\b/gi,`&lt;script`).replace(/<\/(script|title|head|body|html)\b/gi,`&lt;/$1`)}var w=`.md-pdf {
  color-scheme: light;
  font-family: Inter, ui-sans-serif, system-ui, "Segoe UI", "Noto Sans", "Noto Sans CJK SC", "Noto Sans CJK JP", "Noto Sans CJK KR", "Noto Sans Devanagari", sans-serif;
  font-size: 11pt;
  line-height: 1.5;
  color: #1f2328;
  background: #fff;
}
.md-pdf h1, .md-pdf h2, .md-pdf h3, .md-pdf h4, .md-pdf h5, .md-pdf h6,
.md-pdf .md-h1, .md-pdf .md-h2, .md-pdf .md-h3, .md-pdf .md-h4, .md-pdf .md-h5, .md-pdf .md-h6 {
  margin: 1.1em 0 0.4em;
  line-height: 1.25;
  font-weight: 700;
  break-after: avoid;
  page-break-after: avoid;
}
.md-pdf h1, .md-pdf .md-h1 { font-size: 1.6em; }
.md-pdf h2, .md-pdf .md-h2 { font-size: 1.35em; }
.md-pdf h3, .md-pdf .md-h3 { font-size: 1.15em; }
.md-pdf h4, .md-pdf .md-h4 { font-size: 1em; }
.md-pdf h5, .md-pdf .md-h5 { font-size: 0.92em; }
.md-pdf h6, .md-pdf .md-h6 { font-size: 0.85em; color: #57606a; }
.md-pdf p { margin: 0.55em 0; }
.md-pdf a { color: #0969da; }
.md-pdf ul, .md-pdf ol { margin: 0.55em 0; padding-left: 1.4em; }
.md-pdf blockquote {
  margin: 0.8em 0;
  padding-left: 0.9em;
  border-left: 3px solid #d0d7de;
  color: #57606a;
  break-inside: avoid;
}
.md-pdf hr { border: none; border-top: 1px solid #d0d7de; margin: 1.2em 0; }
.md-pdf img { max-width: 100%; height: auto; break-inside: avoid; }
.md-pdf .md-mermaid { margin: 0.8em 0; overflow: visible; break-inside: avoid; page-break-inside: avoid; }
.md-pdf .md-mermaid svg { max-width: 100%; height: auto; }
.md-pdf .md-img-omit:not(:empty) {
  font-style: italic;
  color: #57606a;
}
.md-pdf :not(pre) > code {
  font-family: "JetBrains Mono", ui-monospace, "Cascadia Code", "SF Mono", Menlo, Consolas, monospace;
  font-size: 0.9em;
  background: #f6f8fa;
  padding: 0.1em 0.35em;
  border-radius: 4px;
}
.md-pdf pre {
  margin: 0.8em 0;
  padding: 0.7em 0.9em;
  background: #f6f8fa;
  border: 1px solid #d0d7de;
  border-radius: 6px;
  white-space: pre;
  overflow-x: auto;
  box-decoration-break: clone;
  -webkit-box-decoration-break: clone;
}
.md-pdf.is-wrap pre {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  overflow-x: visible;
}
.md-pdf pre[data-lang] { padding-top: 1.55em; position: relative; }
.md-pdf pre[data-lang]::before {
  content: attr(data-lang);
  position: absolute;
  top: 0.35em;
  right: 0.7em;
  font-family: ui-sans-serif, system-ui, sans-serif;
  font-size: 8pt;
  letter-spacing: 0.04em;
  color: #57606a;
}
.md-pdf pre code {
  font-family: "JetBrains Mono", ui-monospace, "Cascadia Code", "SF Mono", Menlo, Consolas, monospace;
  font-size: 9pt;
  line-height: 1.45;
  background: none;
  padding: 0;
}
.md-pdf .md-line { display: block; }
.md-pdf .md-ln {
  display: inline-block;
  margin-right: 0.9em;
  text-align: right;
  color: #8c959f;
  user-select: none;
}
.md-pdf table {
  border-collapse: collapse;
  width: 100%;
  margin: 0.8em 0;
  font-size: 0.92em;
}
.md-pdf thead { display: table-header-group; }
.md-pdf tr { break-inside: avoid; page-break-inside: avoid; }
.md-pdf th, .md-pdf td {
  border: 1px solid #d0d7de;
  padding: 0.35em 0.55em;
  text-align: left;
  vertical-align: top;
  overflow-wrap: anywhere;
}
.md-pdf th { background: #eef1f4; font-weight: 650; }
.md-pdf th[align="center"], .md-pdf td[align="center"] { text-align: center; }
.md-pdf th[align="right"], .md-pdf td[align="right"] { text-align: right; }
.md-pdf input[type="checkbox"] { margin-right: 0.35em; }
.md-pdf kbd {
  font-family: "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace;
  font-size: 0.85em;
  padding: 0.05em 0.35em;
  border: 1px solid #d0d7de;
  border-bottom-width: 2px;
  border-radius: 4px;
}
.md-pdf .hljs-keyword, .md-pdf .hljs-selector-tag, .md-pdf .hljs-literal { color: #cf222e; }
.md-pdf .hljs-string, .md-pdf .hljs-doctag, .md-pdf .hljs-regexp { color: #0a3069; }
.md-pdf .hljs-comment, .md-pdf .hljs-quote { color: #6e7781; font-style: italic; }
.md-pdf .hljs-number, .md-pdf .hljs-meta, .md-pdf .hljs-built_in, .md-pdf .hljs-symbol { color: #0550ae; }
.md-pdf .hljs-title, .md-pdf .hljs-name, .md-pdf .hljs-section { color: #8250df; }
.md-pdf .hljs-attr, .md-pdf .hljs-attribute, .md-pdf .hljs-variable, .md-pdf .hljs-type,
.md-pdf .hljs-params, .md-pdf .hljs-selector-class, .md-pdf .hljs-selector-id { color: #953800; }
.md-pdf .hljs-addition { color: #116329; }
.md-pdf .hljs-deletion { color: #82071e; }`;function T(e){return e===`letter`?`letter`:`A4`}function E(e){return/^[a-z]{2}(?:-[A-Za-z0-9]+)?$/.test(e)?e:`en`}var D=`6mm 12mm 7mm`;function O(e,t){let n=T(t.paper),r=t.orientation===`landscape`?`landscape`:`portrait`,i=t.wrapCode?` is-wrap`:``,a=y(g(t.title,`Markdown`));return`<!DOCTYPE html>
<html lang="${E(t.lang)}">
<head>
<meta charset="utf-8">
<title>${a}</title>
<style>
@page { size: ${n} ${r}; margin: ${D}; @bottom-center { content: counter(page); font-family: ui-sans-serif, system-ui, sans-serif; font-size: 9pt; color: #57606a; } }
html, body { margin: 0; background: #fff; }
${w}
</style>
</head>
<body class="md-pdf${i}">
${x(e)}
</body>
</html>
`}var k={breaks:!0,gfm:!0,headerIds:!0,mangle:!1},A=`/`.replace(/\/$/,``),j=null,M=null;function N(e,t){if(t())return Promise.resolve();let n=document.querySelector(`script[src="${e}"]`);return n?n.dataset.loaded===`true`||t()?Promise.resolve():new Promise((t,r)=>{n.addEventListener(`load`,()=>t(),{once:!0}),n.addEventListener(`error`,()=>r(Error(`Failed to load ${e}`)),{once:!0})}):new Promise((t,n)=>{let r=document.createElement(`script`);r.src=e,r.async=!1,r.addEventListener(`load`,()=>{r.dataset.loaded=`true`,t()},{once:!0}),r.addEventListener(`error`,()=>{r.remove(),n(Error(`Failed to load ${e}`))},{once:!0}),document.body.appendChild(r)})}function P(){return window.marked?Promise.resolve():(j||=N(`${A}/lib/marked.min.js`,()=>!!window.marked).catch(e=>{throw j=null,e}),j)}function F(){return window.hljs?Promise.resolve():(M||=N(`${A}/lib/highlight.min.js`,()=>!!window.hljs).catch(e=>{throw M=null,e}),M)}function I(e,t,n){for(let r of e.querySelectorAll(`pre code`)){let e=r.textContent??``,i=m(r.className),a=r.parentElement;a&&(i?a.setAttribute(`data-lang`,i):a.removeAttribute(`data-lang`));let o=t&&i&&t.getLanguage(i)?t.highlight(e,{language:i}).value:y(e);t&&i&&t.getLanguage(i)&&r.classList.add(`hljs`),n&&(o=b(o)),r.innerHTML=o}}function ee(e,t){let n=document.createElement(`iframe`);n.title=t,n.setAttribute(`aria-hidden`,`true`),n.style.cssText=`position:fixed;left:-10000px;top:0;width:800px;height:1100px;border:0`,document.body.appendChild(n);let r=n.contentWindow,i=r?.document;if(!r||!i)throw n.remove(),Error(`print-frame`);r.addEventListener(`afterprint`,()=>n.remove(),{once:!0}),i.open(),i.write(e),i.close(),window.setTimeout(()=>{r.focus(),r.print()},0)}function L(){let e=document.querySelector(`[data-md-pdf-strings]`);if(!e)return null;try{return JSON.parse(e.textContent||`{}`)}catch{return null}}function R(){let f=document.querySelector(`[data-md-pdf-tool]`);if(!f||f.dataset.mdPdfBound===`1`)return;f.dataset.mdPdfBound=`1`;let p=L();if(!p)return;let m=f.querySelector(`[data-md-pdf-input]`),h=f.querySelector(`[data-md-pdf-output]`),y=f.querySelector(`[data-md-pdf-output-panel]`),b=f.querySelector(`[data-md-pdf-input-host]`),x=f.querySelector(`[data-md-pdf-error]`),S=f.querySelector(`[data-md-pdf-warn]`),C=f.querySelector(`[data-md-pdf-print]`),w=f.querySelector(`[data-md-pdf-file]`),T=f.querySelector(`[data-md-pdf-file-name]`),E=f.querySelector(`[data-md-pdf-paper]`),D=f.querySelector(`[data-md-pdf-orientation]`),A=f.querySelector(`[data-md-pdf-wrap]`),j=f.querySelector(`[data-md-pdf-lines]`),M=f.querySelector(`[data-md-pdf-example]`),N=f.querySelector(`[data-md-pdf-clear]`);if(!m||!h||!x||!C||!E||!D||!A||!j)return;let R=f.dataset.lang||`en`,z=``,B=p.defaultTitle,V=0,H=!1,U=0,W=0,G=!1,K=d(`markdown-to-pdf`),q=b?u(b,m):()=>{};function J(e){x.textContent=e,x.hidden=!1}function Y(){x.hidden=!0,x.textContent=``}function X(){C.disabled=G||z.trim()===``}function Z(){if(!S)return;if(H){S.textContent=p.mermaidKept,S.hidden=!1;return}let e=!window.hljs;S.textContent=e?p.highlightLoadFailed:``,S.hidden=!e}function Q(){h.classList.toggle(`is-wrap`,A.checked)}function te(){return{paper:E.value===`letter`?`letter`:`a4`,orientation:D.value===`landscape`?`landscape`:`portrait`,wrapCode:A.checked,title:B,lang:R}}async function $(r=!1){let i=++U;H=!1,q(),y&&s(y,m.value.length===0),Q();let a=m.value;if(a.trim()===``){z=``,h.replaceChildren(),Y(),Z(),X();return}if(_(a)){z=``,h.replaceChildren(),J(p.errorTooLarge),Z(),X(),r&&K.start()?.fail(`invalid_input`);return}if(v(a)){z=``,h.replaceChildren(),J(p.errorBinary),Z(),X(),r&&K.start()?.fail(`invalid_input`);return}let o=r?K.start():null;try{await P()}catch{z=``,h.textContent=``,J(p.markedLoadFailed),X(),o?.fail(`processing_error`);return}if(!window.hljs)try{await F()}catch{}if(Z(),!window.marked)z=``,J(p.markedLoadFailed),X(),o?.fail(`processing_error`);else try{let r=t(window.marked.parse(a,k));e(r,document),I(r,window.hljs,j.checked);let s=document.createElement(`div`);if(s.append(r.cloneNode(!0)),z=s.innerHTML,n(r),h.replaceChildren(r),Y(),X(),o?.complete(),i!==U)return;ae(i)}catch(e){z=``;let t=e instanceof Error?e.message:String(e);J(p.renderError.replace(`{message}`,t)),X(),o?.fail(`invalid_input`)}}function ne(e,t){window.clearTimeout(V),V=window.setTimeout(()=>{$(e)},t)}m.addEventListener(`input`,e=>{e.isTrusted&&K.changed(),ne(e.isTrusted,e.isTrusted?150:0)}),j.addEventListener(`change`,()=>{K.changed(),$(!1)}),A.addEventListener(`change`,()=>{K.changed(),Q()});for(let e of[E,D])e.addEventListener(`change`,()=>K.changed());async function re(e){let t=p,n=m;if(K.changed(),e.size>1048576){J(t.errorTooLarge),i(f,[]);return}let r;try{r=await e.text()}catch{J(t.errorRead),a(f);return}v(r)?(J(t.errorBinary),a(f)):(B=g(e.name,t.defaultTitle),T&&(T.textContent=e.name),o(n,r))}l(f,w,e=>{let t=e[0];t&&re(t)},{clickToOpen:!1});async function ie(e,t){if(!e.includes(`language-mermaid`))return H=!1,Z(),e;let n=document.createElement(`div`);n.hidden=!0,n.innerHTML=e,document.body.append(n);try{let i=await r(n,`default`,`md-pdf-print-${t}`,()=>t===W);return t===W?(H=i.loadFailed||i.failed.length>0,Z(),n.innerHTML):e}finally{n.remove()}}async function ae(e){let t=await r(h,`default`,`md-pdf-preview-${e}`,()=>e===U);e===U&&(H=t.loadFailed||t.failed.length>0,Z())}async function oe(){let e=z;if(!e||G)return;let t=++W;G=!0,X();try{let n=await ie(e,t);if(t!==W)return;ee(O(n,te()),p.printFrame),Y()}catch{t===W&&J(p.printFailed)}finally{t===W&&(G=!1,X())}}C.addEventListener(`click`,()=>{oe()}),N&&N.addEventListener(`click`,()=>{B=p.defaultTitle,T&&(T.textContent=``),o(m,``),a(f)}),M&&c(M,()=>{B=p.defaultTitle,T&&(T.textContent=``),o(m,p.example),a(f)}),Q(),X(),P().catch(()=>void 0),F().catch(()=>void 0)}document.readyState===`loading`?document.addEventListener(`DOMContentLoaded`,R,{once:!0}):R();