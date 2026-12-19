import{n as e,r as t,t as n}from"./markdown-sanitize.rp4uH8sz.js";import{t as r}from"./mermaid-draw.Cu9ZqSON.js";import{t as i}from"./read-open-text.BxNrtF6b.js";import{t as a}from"./page-files.C_ouYgxE.js";import{a as o,f as s,g as c,i as l,n as u,r as d}from"./tool-ui.B5Kw4fZu.js";import{t as f}from"./automatic-use.CgQ4B9G3.js";import{t as p}from"./result-open-with.vk-aHdiG.js";var m={breaks:!0,gfm:!0,headerIds:!0,mangle:!1},h=`/`.replace(/\/$/,``),g=null;function _(){return window.marked?Promise.resolve():(g||=new Promise((e,t)=>{let n=`${h}/lib/marked.min.js`,r=document.querySelector(`script[src="${n}"]`);if(r){if(r.dataset.loaded===`true`){e();return}r.addEventListener(`load`,()=>e(),{once:!0}),r.addEventListener(`error`,()=>t(Error(`Failed to load ${n}`)),{once:!0});return}let i=document.createElement(`script`);i.src=n,i.async=!1,i.addEventListener(`load`,()=>{i.dataset.loaded=`true`,e()},{once:!0}),i.addEventListener(`error`,()=>{i.remove(),t(Error(`Failed to load ${n}`))},{once:!0}),document.body.appendChild(i)}).catch(e=>{throw g=null,e}),g)}function v(){let e=document.querySelector(`[data-md-strings]`);if(!e)return null;try{return JSON.parse(e.textContent||`{}`)}catch{return null}}function y(){let h=document.querySelector(`[data-md-tool]`);if(!h)return;let g=v();if(!g)return;let y=g,b=h.querySelector(`[data-md-input]`),x=h.querySelector(`[data-md-output]`),S=h.querySelector(`[data-md-error]`);if(!b||!x||!S)return;let C=b,w=x,T=S,E=h.querySelector(`[data-md-sync-scroll]`),D=h.querySelector(`[data-md-input-host]`),O=h.querySelector(`[data-md-output-panel]`),k=h.querySelector(`[data-md-example]`),A=h.querySelector(`[data-md-drop]`),j=h.querySelector(`[data-md-file]`);A&&j&&u(A,j,e=>{let t=e[0];t&&i(t).then(e=>{`error`in e?(a(A),T.textContent=e.error,T.hidden=!1):(T.hidden=!0,s(C,e.text))})});let M=D?d(D,C):()=>{},N=h.querySelector(`[data-md-copy-html]`),P=h.querySelector(`[data-md-copy-md]`),F=h.querySelector(`[data-md-download]`);function I(){let e=C.value.trim()===``;for(let t of[N,P,F])t&&(t.disabled=e)}let L=``,R=0,z=f(`markdown-preview`);function B(){return document.documentElement.dataset.theme===`dark`?`dark`:`default`}function V(e,t){let n=document.createElement(`p`);n.className=`md-mermaid-error`,n.textContent=t,e.replaceWith(n)}async function H(e){if(e!==R)return;let t=await r(w,B(),`md-mermaid-${e}`,()=>e===R);if(e!==R)return;let n=t.loadFailed?y.mermaidLoadFailed:y.mermaidFailed;for(let e of t.failed)e.isConnected&&V(e,n)}function U(r=!1){M(),O&&c(O,C.value===``),I();let i=r&&C.value.trim()?z.start():null;try{if(window.marked){let r=t(window.marked.parse(C.value,m));document.documentElement.classList.contains(`is-embed`)&&e(r,document);let i=document.createElement(`div`);i.append(r.cloneNode(!0)),L=i.innerHTML,n(r),w.replaceChildren(r),H(++R)}else{R++,L=``,w.textContent=``;let e=document.createElement(`p`);e.className=`md-lib-error`,e.textContent=y.markedLoadFailed,w.appendChild(e)}T.hidden=!0,J(),window.marked?i?.complete():i?.fail(`processing_error`)}catch(e){let t=e instanceof Error?e.message:String(e);T.textContent=y.renderError.replace(`{message}`,t),T.hidden=!1,i?.fail(`invalid_input`)}}function W(e,t=``){let n=C.selectionStart,r=C.selectionEnd,i=C.value.substring(n,r),a=e+i+t;C.value=C.value.substring(0,n)+a+C.value.substring(r);let o=n+e.length+i.length;C.setSelectionRange(o,o),C.focus(),z.changed(),U(!0)}function G(e){let t=C.selectionStart,n=C.value.split(`
`),r=0,i=0;for(let e=0;e<n.length;e++){let a=n[e]??``;if(r+a.length>=t){i=e;break}r+=a.length+1}n[i]=e+(n[i]??``),C.value=n.join(`
`);let a=t+e.length;C.setSelectionRange(a,a),C.focus(),z.changed(),U(!0)}async function K(e,t){await o(t,e,y.copied)||(T.textContent=y.copyFailed,T.hidden=!1)}function q(){return`<!DOCTYPE html>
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
`+L+`
</body>
</html>`}function J(){let e=F?.parentElement;e&&(L?p(e,`markdown-preview.html`,`text/html`,()=>new Blob([q()],{type:`text/html`})):e.querySelector(`[data-result-open-with]`)?.remove())}function Y(){let e=new Blob([q()],{type:`text/html`}),t=URL.createObjectURL(e),n=document.createElement(`a`);n.href=t,n.download=`markdown-preview.html`,n.click(),URL.revokeObjectURL(t)}C.addEventListener(`input`,e=>{e.isTrusted?(z.changed(),window.marked?U(!0):_().catch(()=>void 0).finally(()=>U(!0))):U()});let X={bold:()=>W(`**`,`**`),italic:()=>W(`*`,`*`),heading:()=>G(`## `),link:()=>W(`[`,`](url)`),image:()=>W(`![alt text](`,`)`),code:()=>W("`","`"),list:()=>G(`- `)};h.querySelectorAll(`[data-md-insert]`).forEach(e=>{let t=e.dataset.mdInsert??``,n=X[t];n&&e.addEventListener(`click`,n)});let Z=h.querySelector(`[data-md-clear]`);Z&&Z.addEventListener(`click`,()=>{C.value=``,U(),A&&a(A)}),N&&N.addEventListener(`click`,()=>{K(L,N)}),P&&P.addEventListener(`click`,()=>{K(C.value,P)}),F&&F.addEventListener(`click`,Y);let Q=!1,$=!1;C.addEventListener(`scroll`,()=>{if(!E||!E.checked||Q)return;$=!0;let e=C.scrollHeight-C.clientHeight,t=e>0?C.scrollTop/e:0;w.scrollTop=t*(w.scrollHeight-w.clientHeight),requestAnimationFrame(()=>{$=!1})}),w.addEventListener(`scroll`,()=>{if(!E||!E.checked||$)return;Q=!0;let e=w.scrollHeight-w.clientHeight,t=e>0?w.scrollTop/e:0;C.scrollTop=t*(C.scrollHeight-C.clientHeight),requestAnimationFrame(()=>{Q=!1})}),k&&l(k,()=>{s(C,y.example),A&&a(A)}),new MutationObserver(()=>{w.querySelector(`.md-mermaid, code.language-mermaid`)&&U()}).observe(document.documentElement,{attributes:!0,attributeFilter:[`data-theme`]}),_().catch(()=>{}).finally(()=>{U()})}document.readyState===`loading`?document.addEventListener(`DOMContentLoaded`,y,{once:!0}):y();