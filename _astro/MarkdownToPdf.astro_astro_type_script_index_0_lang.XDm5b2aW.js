import{n as e,t}from"./markdown-sanitize.BKKh4FOX.js";import{a as n,t as r}from"./page-files.C_ouYgxE.js";import{f as i,g as a,i as o,n as s,r as c}from"./tool-ui.B5Kw4fZu.js";import{t as l}from"./automatic-use.CgQ4B9G3.js";var u=1048576,d=/(?:^|\s)(?:language|lang)-([\w#+.-]+)/;function f(e){return d.exec(e)?.[1]??``}function p(e){let t=e.replace(/^.*[/\\]/,``).trim();return t.replace(/\.(?:md|markdown|txt)$/i,``).trim()||t}function m(e,t){return[...((e.trim()?p(e):``)||t).trim()||`Markdown`].slice(0,120).join(``)}function h(e){return e.length>1048576?!0:e.length*3<=1048576?!1:new TextEncoder().encode(e).byteLength>u}function g(e){return e.includes(`\0`)}function _(e){return e.replace(/&/g,`&amp;`).replace(/</g,`&lt;`).replace(/>/g,`&gt;`).replace(/"/g,`&quot;`)}function v(e){let t=e.split(`
`);t.length>1&&t[t.length-1]===``&&t.pop();let n=String(Math.max(t.length,1)).length;return t.map((e,t)=>{let r=String(t+1),i=e.length>0?e:` `;return`<span class="md-line"><span class="md-ln" style="min-width:${n+1}ch" aria-hidden="true">${r}</span>${i}</span>`}).join(`
`)}function y(e){return e.replace(/<!--/g,`&lt;!--`).replace(/<(script|style)\b/gi,`&lt;$1`).replace(/<\/(script|style|title|head|body|html)\b/gi,`&lt;/$1`)}var b=`.md-pdf {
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
.md-pdf .hljs-deletion { color: #82071e; }`;function x(e){return e===`letter`?`letter`:`A4`}function S(e){return/^[a-z]{2}(?:-[A-Za-z0-9]+)?$/.test(e)?e:`en`}var C=`6mm 12mm 7mm`;function w(e,t){let n=x(t.paper),r=t.orientation===`landscape`?`landscape`:`portrait`,i=t.wrapCode?` is-wrap`:``,a=_(m(t.title,`Markdown`));return`<!DOCTYPE html>
<html lang="${S(t.lang)}">
<head>
<meta charset="utf-8">
<title>${a}</title>
<style>
@page { size: ${n} ${r}; margin: ${C}; @bottom-center { content: counter(page); font-family: ui-sans-serif, system-ui, sans-serif; font-size: 9pt; color: #57606a; } }
html, body { margin: 0; background: #fff; }
${b}
</style>
</head>
<body class="md-pdf${i}">
${y(e)}
</body>
</html>
`}var T={breaks:!0,gfm:!0,headerIds:!0,mangle:!1},E=`/`.replace(/\/$/,``),D=null,O=null;function k(e,t){if(t())return Promise.resolve();let n=document.querySelector(`script[src="${e}"]`);return n?n.dataset.loaded===`true`||t()?Promise.resolve():new Promise((t,r)=>{n.addEventListener(`load`,()=>t(),{once:!0}),n.addEventListener(`error`,()=>r(Error(`Failed to load ${e}`)),{once:!0})}):new Promise((t,n)=>{let r=document.createElement(`script`);r.src=e,r.async=!1,r.addEventListener(`load`,()=>{r.dataset.loaded=`true`,t()},{once:!0}),r.addEventListener(`error`,()=>{r.remove(),n(Error(`Failed to load ${e}`))},{once:!0}),document.body.appendChild(r)})}function A(){return window.marked?Promise.resolve():(D||=k(`${E}/lib/marked.min.js`,()=>!!window.marked).catch(e=>{throw D=null,e}),D)}function j(){return window.hljs?Promise.resolve():(O||=k(`${E}/lib/highlight.min.js`,()=>!!window.hljs).catch(e=>{throw O=null,e}),O)}function M(e,t,n){for(let r of e.querySelectorAll(`pre code`)){let e=r.textContent??``,i=f(r.className),a=r.parentElement;a&&(i?a.setAttribute(`data-lang`,i):a.removeAttribute(`data-lang`));let o=t&&i&&t.getLanguage(i)?t.highlight(e,{language:i}).value:_(e);t&&i&&t.getLanguage(i)&&r.classList.add(`hljs`),n&&(o=v(o)),r.innerHTML=o}}function N(e,t){for(let n of Array.from(e.querySelectorAll(`img`))){let e=n.getAttribute(`src`)??``;if(/^data:image\/(?:png|jpe?g|gif|webp|avif|bmp);base64,/i.test(e))continue;let r=t.createElement(`span`);r.className=`md-img-omit`,r.textContent=n.getAttribute(`alt`)||``,n.replaceWith(r)}}function P(e,t){let n=document.createElement(`iframe`);n.title=t,n.setAttribute(`aria-hidden`,`true`),n.style.cssText=`position:fixed;left:-10000px;top:0;width:800px;height:1100px;border:0`,document.body.appendChild(n);let r=n.contentWindow,i=r?.document;if(!r||!i)throw n.remove(),Error(`print-frame`);r.addEventListener(`afterprint`,()=>n.remove(),{once:!0}),i.open(),i.write(e),i.close(),window.setTimeout(()=>{r.focus(),r.print()},0)}function F(){let e=document.querySelector(`[data-md-pdf-strings]`);if(!e)return null;try{return JSON.parse(e.textContent||`{}`)}catch{return null}}function I(){let u=document.querySelector(`[data-md-pdf-tool]`);if(!u||u.dataset.mdPdfBound===`1`)return;u.dataset.mdPdfBound=`1`;let d=F();if(!d)return;let f=u.querySelector(`[data-md-pdf-input]`),p=u.querySelector(`[data-md-pdf-output]`),_=u.querySelector(`[data-md-pdf-output-panel]`),v=u.querySelector(`[data-md-pdf-input-host]`),y=u.querySelector(`[data-md-pdf-error]`),b=u.querySelector(`[data-md-pdf-warn]`),x=u.querySelector(`[data-md-pdf-print]`),S=u.querySelector(`[data-md-pdf-file]`),C=u.querySelector(`[data-md-pdf-file-name]`),E=u.querySelector(`[data-md-pdf-paper]`),D=u.querySelector(`[data-md-pdf-orientation]`),O=u.querySelector(`[data-md-pdf-wrap]`),k=u.querySelector(`[data-md-pdf-lines]`),I=u.querySelector(`[data-md-pdf-example]`),L=u.querySelector(`[data-md-pdf-clear]`);if(!f||!p||!y||!x||!E||!D||!O||!k)return;let R=u.dataset.lang||`en`,z=``,B=d.defaultTitle,V=0,H=l(`markdown-to-pdf`),U=v?c(v,f):()=>{};function W(e){y.textContent=e,y.hidden=!1}function G(){y.hidden=!0,y.textContent=``}function K(){x.disabled=z.trim()===``}function q(){p.classList.toggle(`is-wrap`,O.checked)}function J(){return{paper:E.value===`letter`?`letter`:`a4`,orientation:D.value===`landscape`?`landscape`:`portrait`,wrapCode:O.checked,title:B,lang:R}}async function Y(n=!1){U(),_&&a(_,f.value.length===0),q();let r=f.value;if(r.trim()===``){z=``,p.replaceChildren(),G(),K();return}if(h(r)){z=``,p.replaceChildren(),W(d.errorTooLarge),K(),n&&H.start()?.fail(`invalid_input`);return}if(g(r)){z=``,p.replaceChildren(),W(d.errorBinary),K(),n&&H.start()?.fail(`invalid_input`);return}let i=n?H.start():null;try{await A()}catch{z=``,p.textContent=``,W(d.markedLoadFailed),K(),i?.fail(`processing_error`);return}if(!window.hljs)try{await j()}catch{}if(b&&(b.textContent=window.hljs?``:d.highlightLoadFailed,b.hidden=!!window.hljs),!window.marked)z=``,W(d.markedLoadFailed),K(),i?.fail(`processing_error`);else try{let n=e(window.marked.parse(r,T));N(n,document),M(n,window.hljs,k.checked);let a=document.createElement(`div`);a.append(n.cloneNode(!0)),z=a.innerHTML,t(n),p.replaceChildren(n),G(),K(),i?.complete()}catch(e){z=``;let t=e instanceof Error?e.message:String(e);W(d.renderError.replace(`{message}`,t)),K(),i?.fail(`invalid_input`)}}function X(e,t){window.clearTimeout(V),V=window.setTimeout(()=>{Y(e)},t)}f.addEventListener(`input`,e=>{e.isTrusted&&H.changed(),X(e.isTrusted,e.isTrusted?150:0)}),k.addEventListener(`change`,()=>{H.changed(),Y(!1)}),O.addEventListener(`change`,()=>{H.changed(),q()});for(let e of[E,D])e.addEventListener(`change`,()=>H.changed());async function Z(e){let t=d,a=f;if(H.changed(),e.size>1048576){W(t.errorTooLarge),n(u,[]);return}let o;try{o=await e.text()}catch{W(t.errorRead),r(u);return}g(o)?(W(t.errorBinary),r(u)):(B=m(e.name,t.defaultTitle),C&&(C.textContent=e.name),i(a,o))}s(u,S,e=>{let t=e[0];t&&Z(t)},{clickToOpen:!1}),x.addEventListener(`click`,()=>{if(z)try{P(w(z,J()),d.printFrame),G()}catch{W(d.printFailed)}}),L&&L.addEventListener(`click`,()=>{B=d.defaultTitle,C&&(C.textContent=``),i(f,``),r(u)}),I&&o(I,()=>{B=d.defaultTitle,C&&(C.textContent=``),i(f,d.example),r(u)}),q(),K(),A().catch(()=>void 0),j().catch(()=>void 0)}document.readyState===`loading`?document.addEventListener(`DOMContentLoaded`,I,{once:!0}):I();