import{n as e,t}from"./markdown-sanitize.BKKh4FOX.js";import{t as n}from"./mermaid-draw.Cu9ZqSON.js";import{t as r}from"./read-open-text.BxNrtF6b.js";import{t as i}from"./page-files.C_ouYgxE.js";import{a,f as o,g as s,i as c,n as l,r as u}from"./tool-ui.B5Kw4fZu.js";import{t as d}from"./automatic-use.CgQ4B9G3.js";import{t as f}from"./result-open-with.CorLTc3k.js";var p={breaks:!0,gfm:!0,headerIds:!0,mangle:!1},m=`/`.replace(/\/$/,``),h=null;function g(){return window.marked?Promise.resolve():(h||=new Promise((e,t)=>{let n=`${m}/lib/marked.min.js`,r=document.querySelector(`script[src="${n}"]`);if(r){if(r.dataset.loaded===`true`){e();return}r.addEventListener(`load`,()=>e(),{once:!0}),r.addEventListener(`error`,()=>t(Error(`Failed to load ${n}`)),{once:!0});return}let i=document.createElement(`script`);i.src=n,i.async=!1,i.addEventListener(`load`,()=>{i.dataset.loaded=`true`,e()},{once:!0}),i.addEventListener(`error`,()=>{i.remove(),t(Error(`Failed to load ${n}`))},{once:!0}),document.body.appendChild(i)}).catch(e=>{throw h=null,e}),h)}function _(){let e=document.querySelector(`[data-md-strings]`);if(!e)return null;try{return JSON.parse(e.textContent||`{}`)}catch{return null}}function v(){let m=document.querySelector(`[data-md-tool]`);if(!m)return;let h=_();if(!h)return;let v=h,y=m.querySelector(`[data-md-input]`),b=m.querySelector(`[data-md-output]`),x=m.querySelector(`[data-md-error]`);if(!y||!b||!x)return;let S=y,C=b,w=x,T=m.querySelector(`[data-md-sync-scroll]`),E=m.querySelector(`[data-md-input-host]`),D=m.querySelector(`[data-md-output-panel]`),O=m.querySelector(`[data-md-example]`),k=m.querySelector(`[data-md-drop]`),A=m.querySelector(`[data-md-file]`);k&&A&&l(k,A,e=>{let t=e[0];t&&r(t).then(e=>{`error`in e?(i(k),w.textContent=e.error,w.hidden=!1):(w.hidden=!0,o(S,e.text))})});let j=E?u(E,S):()=>{},M=m.querySelector(`[data-md-copy-html]`),N=m.querySelector(`[data-md-copy-md]`),P=m.querySelector(`[data-md-download]`);function F(){let e=S.value.trim()===``;for(let t of[M,N,P])t&&(t.disabled=e)}let I=``,L=0,R=d(`markdown-preview`);function z(){return document.documentElement.dataset.theme===`dark`?`dark`:`default`}function B(e,t){let n=document.createElement(`p`);n.className=`md-mermaid-error`,n.textContent=t,e.replaceWith(n)}async function V(e){if(e!==L)return;let t=await n(C,z(),`md-mermaid-${e}`,()=>e===L);if(e!==L)return;let r=t.loadFailed?v.mermaidLoadFailed:v.mermaidFailed;for(let e of t.failed)e.isConnected&&B(e,r)}function H(n=!1){j(),D&&s(D,S.value===``),F();let r=n&&S.value.trim()?R.start():null;try{if(window.marked){let n=e(window.marked.parse(S.value,p)),r=document.createElement(`div`);r.append(n.cloneNode(!0)),I=r.innerHTML,t(n),C.replaceChildren(n),V(++L)}else{L++,I=``,C.textContent=``;let e=document.createElement(`p`);e.className=`md-lib-error`,e.textContent=v.markedLoadFailed,C.appendChild(e)}w.hidden=!0,q(),window.marked?r?.complete():r?.fail(`processing_error`)}catch(e){let t=e instanceof Error?e.message:String(e);w.textContent=v.renderError.replace(`{message}`,t),w.hidden=!1,r?.fail(`invalid_input`)}}function U(e,t=``){let n=S.selectionStart,r=S.selectionEnd,i=S.value.substring(n,r),a=e+i+t;S.value=S.value.substring(0,n)+a+S.value.substring(r);let o=n+e.length+i.length;S.setSelectionRange(o,o),S.focus(),R.changed(),H(!0)}function W(e){let t=S.selectionStart,n=S.value.split(`
`),r=0,i=0;for(let e=0;e<n.length;e++){let a=n[e]??``;if(r+a.length>=t){i=e;break}r+=a.length+1}n[i]=e+(n[i]??``),S.value=n.join(`
`);let a=t+e.length;S.setSelectionRange(a,a),S.focus(),R.changed(),H(!0)}async function G(e,t){await a(t,e,v.copied)||(w.textContent=v.copyFailed,w.hidden=!1)}function K(){return`<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Markdown Preview</title>
    <style>
        body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
            line-height: 1.6;
            max-width: 800px;
            margin: 2rem auto;
            padding: 0 1rem;
            color: #333;
        }
        code {
            background: #f4f4f4;
            padding: 0.2em 0.4em;
            border-radius: 3px;
            font-family: "Courier New", monospace;
        }
        pre {
            background: #f4f4f4;
            padding: 1rem;
            border-radius: 5px;
            overflow-x: auto;
        }
        pre code {
            background: none;
            padding: 0;
        }
        table {
            border-collapse: collapse;
            width: 100%;
            margin: 1rem 0;
        }
        th, td {
            border: 1px solid #ddd;
            padding: 0.5rem;
            text-align: left;
        }
        th {
            background: #f4f4f4;
        }
        blockquote {
            border-left: 4px solid #ddd;
            padding-left: 1rem;
            margin-left: 0;
            color: #666;
        }
        img {
            max-width: 100%;
        }
    </style>
</head>
<body>
`+I+`
</body>
</html>`}function q(){let e=P?.parentElement;e&&(I?f(e,`markdown-preview.html`,`text/html`,()=>new Blob([K()],{type:`text/html`})):e.querySelector(`[data-result-open-with]`)?.remove())}function J(){let e=new Blob([K()],{type:`text/html`}),t=URL.createObjectURL(e),n=document.createElement(`a`);n.href=t,n.download=`markdown-preview.html`,n.click(),URL.revokeObjectURL(t)}S.addEventListener(`input`,e=>{e.isTrusted?(R.changed(),window.marked?H(!0):g().catch(()=>void 0).finally(()=>H(!0))):H()});let Y={bold:()=>U(`**`,`**`),italic:()=>U(`*`,`*`),heading:()=>W(`## `),link:()=>U(`[`,`](url)`),image:()=>U(`![alt text](`,`)`),code:()=>U("`","`"),list:()=>W(`- `)};m.querySelectorAll(`[data-md-insert]`).forEach(e=>{let t=e.dataset.mdInsert??``,n=Y[t];n&&e.addEventListener(`click`,n)});let X=m.querySelector(`[data-md-clear]`);X&&X.addEventListener(`click`,()=>{S.value=``,H(),k&&i(k)}),M&&M.addEventListener(`click`,()=>{G(I,M)}),N&&N.addEventListener(`click`,()=>{G(S.value,N)}),P&&P.addEventListener(`click`,J);let Z=!1,Q=!1;S.addEventListener(`scroll`,()=>{if(!T||!T.checked||Z)return;Q=!0;let e=S.scrollHeight-S.clientHeight,t=e>0?S.scrollTop/e:0;C.scrollTop=t*(C.scrollHeight-C.clientHeight),requestAnimationFrame(()=>{Q=!1})}),C.addEventListener(`scroll`,()=>{if(!T||!T.checked||Q)return;Z=!0;let e=C.scrollHeight-C.clientHeight,t=e>0?C.scrollTop/e:0;S.scrollTop=t*(S.scrollHeight-S.clientHeight),requestAnimationFrame(()=>{Z=!1})}),O&&c(O,()=>{o(S,v.example),k&&i(k)}),new MutationObserver(()=>{C.querySelector(`.md-mermaid, code.language-mermaid`)&&H()}).observe(document.documentElement,{attributes:!0,attributeFilter:[`data-theme`]}),g().catch(()=>{}).finally(()=>{H()})}document.readyState===`loading`?document.addEventListener(`DOMContentLoaded`,v,{once:!0}):v();