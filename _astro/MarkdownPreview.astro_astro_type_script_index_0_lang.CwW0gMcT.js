import{n as e,t}from"./markdown-sanitize.BKKh4FOX.js";import{t as n}from"./read-open-text.BxNrtF6b.js";import{t as r}from"./page-files.C_ouYgxE.js";import{a as i,f as a,g as o,i as s,n as c,r as l}from"./tool-ui.B5Kw4fZu.js";import{t as u}from"./automatic-use.CgQ4B9G3.js";import{t as d}from"./result-open-with.C_O2jCTS.js";var f={breaks:!0,gfm:!0,headerIds:!0,mangle:!1},p=`/`.replace(/\/$/,``),m=null;function h(){return window.marked?Promise.resolve():(m||=new Promise((e,t)=>{let n=`${p}/lib/marked.min.js`,r=document.querySelector(`script[src="${n}"]`);if(r){if(r.dataset.loaded===`true`){e();return}r.addEventListener(`load`,()=>e(),{once:!0}),r.addEventListener(`error`,()=>t(Error(`Failed to load ${n}`)),{once:!0});return}let i=document.createElement(`script`);i.src=n,i.async=!1,i.addEventListener(`load`,()=>{i.dataset.loaded=`true`,e()},{once:!0}),i.addEventListener(`error`,()=>{i.remove(),t(Error(`Failed to load ${n}`))},{once:!0}),document.body.appendChild(i)}).catch(e=>{throw m=null,e}),m)}function g(){let e=document.querySelector(`[data-md-strings]`);if(!e)return null;try{return JSON.parse(e.textContent||`{}`)}catch{return null}}function _(){let p=document.querySelector(`[data-md-tool]`);if(!p)return;let m=g();if(!m)return;let _=m,v=p.querySelector(`[data-md-input]`),y=p.querySelector(`[data-md-output]`),b=p.querySelector(`[data-md-error]`);if(!v||!y||!b)return;let x=v,S=y,C=b,w=p.querySelector(`[data-md-sync-scroll]`),T=p.querySelector(`[data-md-input-host]`),E=p.querySelector(`[data-md-output-panel]`),D=p.querySelector(`[data-md-example]`),O=p.querySelector(`[data-md-drop]`),k=p.querySelector(`[data-md-file]`);O&&k&&c(O,k,e=>{let t=e[0];t&&n(t).then(e=>{`error`in e?(r(O),C.textContent=e.error,C.hidden=!1):(C.hidden=!0,a(x,e.text))})});let A=T?l(T,x):()=>{},j=p.querySelector(`[data-md-copy-html]`),M=p.querySelector(`[data-md-copy-md]`),N=p.querySelector(`[data-md-download]`);function P(){let e=x.value.trim()===``;for(let t of[j,M,N])t&&(t.disabled=e)}let F=``,I=u(`markdown-preview`);function L(n=!1){A(),E&&o(E,x.value===``),P();let r=n&&x.value.trim()?I.start():null;try{if(window.marked){let n=e(window.marked.parse(x.value,f)),r=document.createElement(`div`);r.append(n.cloneNode(!0)),F=r.innerHTML,t(n),S.replaceChildren(n)}else{F=``,S.textContent=``;let e=document.createElement(`p`);e.className=`md-lib-error`,e.textContent=_.markedLoadFailed,S.appendChild(e)}C.hidden=!0,H(),window.marked?r?.complete():r?.fail(`processing_error`)}catch(e){let t=e instanceof Error?e.message:String(e);C.textContent=_.renderError.replace(`{message}`,t),C.hidden=!1,r?.fail(`invalid_input`)}}function R(e,t=``){let n=x.selectionStart,r=x.selectionEnd,i=x.value.substring(n,r),a=e+i+t;x.value=x.value.substring(0,n)+a+x.value.substring(r);let o=n+e.length+i.length;x.setSelectionRange(o,o),x.focus(),I.changed(),L(!0)}function z(e){let t=x.selectionStart,n=x.value.split(`
`),r=0,i=0;for(let e=0;e<n.length;e++){let a=n[e]??``;if(r+a.length>=t){i=e;break}r+=a.length+1}n[i]=e+(n[i]??``),x.value=n.join(`
`);let a=t+e.length;x.setSelectionRange(a,a),x.focus(),I.changed(),L(!0)}async function B(e,t){await i(t,e,_.copied)||(C.textContent=_.copyFailed,C.hidden=!1)}function V(){return`<!DOCTYPE html>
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
`+F+`
</body>
</html>`}function H(){let e=N?.parentElement;e&&(F?d(e,`markdown-preview.html`,`text/html`,()=>new Blob([V()],{type:`text/html`})):e.querySelector(`[data-result-open-with]`)?.remove())}function U(){let e=new Blob([V()],{type:`text/html`}),t=URL.createObjectURL(e),n=document.createElement(`a`);n.href=t,n.download=`markdown-preview.html`,n.click(),URL.revokeObjectURL(t)}x.addEventListener(`input`,e=>{e.isTrusted?(I.changed(),window.marked?L(!0):h().catch(()=>void 0).finally(()=>L(!0))):L()});let W={bold:()=>R(`**`,`**`),italic:()=>R(`*`,`*`),heading:()=>z(`## `),link:()=>R(`[`,`](url)`),image:()=>R(`![alt text](`,`)`),code:()=>R("`","`"),list:()=>z(`- `)};p.querySelectorAll(`[data-md-insert]`).forEach(e=>{let t=e.dataset.mdInsert??``,n=W[t];n&&e.addEventListener(`click`,n)});let G=p.querySelector(`[data-md-clear]`);G&&G.addEventListener(`click`,()=>{x.value=``,L(),O&&r(O)}),j&&j.addEventListener(`click`,()=>{B(F,j)}),M&&M.addEventListener(`click`,()=>{B(x.value,M)}),N&&N.addEventListener(`click`,U);let K=!1,q=!1;x.addEventListener(`scroll`,()=>{if(!w||!w.checked||K)return;q=!0;let e=x.scrollHeight-x.clientHeight,t=e>0?x.scrollTop/e:0;S.scrollTop=t*(S.scrollHeight-S.clientHeight),requestAnimationFrame(()=>{q=!1})}),S.addEventListener(`scroll`,()=>{if(!w||!w.checked||q)return;K=!0;let e=S.scrollHeight-S.clientHeight,t=e>0?S.scrollTop/e:0;x.scrollTop=t*(x.scrollHeight-x.clientHeight),requestAnimationFrame(()=>{K=!1})}),D&&s(D,()=>{a(x,_.example),O&&r(O)}),h().catch(()=>{}).finally(()=>{L()})}document.readyState===`loading`?document.addEventListener(`DOMContentLoaded`,_,{once:!0}):_();