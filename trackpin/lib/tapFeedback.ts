/**
 * Animation au toucher, fiable sur iPhone : Safari n'applique pas « :active » au doigt
 * (et un toucher rapide est trop court pour être vu). On pose donc data-tp="press" à l'appui
 * (le bouton s'enfonce) puis data-tp="release" au relâchement (petit rebond). Un attribut plutôt
 * qu'une classe : React réécrit les classes des boutons quand leur état change. Styles : app/globals.css.
 * Script autonome, exécuté avant l'affichage, sans dépendance.
 */
export const TAP_FEEDBACK_SCRIPT = `(function(){
if(window.__tpTap)return;window.__tpTap=1;
var SEL='button,a[href],summary,[role="switch"],label';
var cur=null;
function target(e){var t=e.target&&e.target.closest?e.target.closest(SEL):null;if(!t||t.disabled||t.getAttribute('aria-disabled')==='true')return null;
if(t.tagName==='A'&&getComputedStyle(t).display==='inline')return null;return t;}
function release(){if(!cur)return;var t=cur;cur=null;t.removeAttribute('data-tp');void t.offsetWidth;t.setAttribute('data-tp','release');
setTimeout(function(){if(t.getAttribute('data-tp')==='release')t.removeAttribute('data-tp');},400);}
document.addEventListener('pointerdown',function(e){if(e.button>0)return;var t=target(e);if(!t)return;cur=t;t.setAttribute('data-tp','press');},{passive:true,capture:true});
document.addEventListener('pointerup',release,{passive:true,capture:true});
document.addEventListener('pointercancel',function(){if(cur){cur.removeAttribute('data-tp');cur=null;}},{passive:true,capture:true});
document.addEventListener('touchstart',function(){},{passive:true});
})();`;
