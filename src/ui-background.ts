import {t} from './i18n/index.js';
import {honorLabel} from './i18n/honor-appearance-i18n.js';
export const battleBackgrounds=[
  {id:'current',label:'originalBlue'},
  {id:'classic',label:'themeClassic'},
  {id:'hybrid',label:'themeHybrid'},
  {id:'dramatic',label:'themeDramatic'},
  {id:'shadowblood-queen',label:'themeShadowbloodQueen'},
] as const;

export function mountBackgroundPicker(host:HTMLElement,select:HTMLSelectElement){
  const equipped='match-appearance';
  let matchBackground='hybrid';
  function localize(){
    const value=select.value;
    select.replaceChildren(new Option(honorLabel('matchAppearance'),equipped),
      ...battleBackgrounds.map(({id,label})=>new Option(`${t(label)} · ${honorLabel('temporary')}`,id)));
    select.value=value||equipped;
  }
  function reset(background='hybrid'){
    matchBackground=background;
    host.dataset.background=background;
    delete host.dataset.honorTablePreview;
    select.value=equipped;
  }
  localize();
  reset();
  select.addEventListener('change',()=>{
    if(select.value===equipped)reset(matchBackground);
    else if(battleBackgrounds.some(theme=>theme.id===select.value)){
      host.dataset.background=select.value;
      host.dataset.honorTablePreview='';
    }
  });
  return {localize,reset};
}
