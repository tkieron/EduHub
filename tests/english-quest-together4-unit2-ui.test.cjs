/*
 * Regresje przymierzalni na skrypcie z opublikowanego HTML.
 * Node VM i minimalne atrapy DOM sprawdzają zdarzenia, stan i wynikowy SVG.
 * To uzupełnienie testu w prawdziwej przeglądarce, bez zależności npm.
 *
 * node --test tests/english-quest-together4-unit2-ui.test.cjs
 * EDUHUB_HTML=path/to/index.html node --test tests/english-quest-together4-unit2-ui.test.cjs
 * node tests/english-quest-together4-unit2-ui.test.cjs path/to/index.html
 */
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const assert = require('node:assert/strict');
const {test} = require('node:test');

function resolveHtml() {
  const override = process.argv.slice(2).find(arg => !arg.startsWith('--')) || process.env.EDUHUB_HTML;
  if (override) return path.resolve(override);
  const repositoryRoot = path.resolve(__dirname, '..');
  const catalog = JSON.parse(fs.readFileSync(path.join(repositoryRoot, 'catalog', 'catalog.json'), 'utf8'));
  const entry = catalog.apps.find(app => app.id === 'english-quest-together4-unit2');
  assert.ok(entry, 'Katalog musi zawierać English Quest — Together 4 Unit 2.');
  return path.join(repositoryRoot, entry.html);
}

const html = fs.readFileSync(resolveHtml(), 'utf8');
const SOURCE = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)]
  .map(match => match[1]).join('\n');
assert.ok(SOURCE, 'Gotowy HTML musi zawierać skrypt aplikacji.');

function harness(store=new Map(),hash=''){
 const nodes=new Map(),events={};const noop=()=>{};
 function node(id){if(!nodes.has(id))nodes.set(id,{innerHTML:'',textContent:'',open:false,isConnected:true,disabled:false,value:'',dataset:{},style:{setProperty:noop},classList:{add:noop,remove:noop,toggle:noop},focus:noop,click:noop,remove:noop,appendChild:noop,scrollIntoView:noop,querySelector:()=>null,querySelectorAll:()=>[],addEventListener:(k,fn)=>{events[id+':'+k]=fn},showModal(){this.open=true},close(){this.open=false}});return nodes.get(id)}
 const sandbox={console,location:{pathname:'/english.html',href:'https://test.local/english.html'+hash,hash},localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)},document:{getElementById:node,querySelector:()=>null,querySelectorAll:()=>[],activeElement:node('focus'),body:node('body'),visibilityState:'visible',createElement:id=>node('new-'+id),addEventListener:(k,fn)=>{events['document:'+k]=fn}},history:{pushState:noop},scrollTo:noop,matchMedia:()=>({matches:false}),addEventListener:(k,fn)=>{events['window:'+k]=fn},setTimeout:()=>0,clearTimeout:noop,Blob,URL,FileReader:class{readAsText(file){this.result=file.payload;this.onload()}}};
 sandbox.window=sandbox;const ctx=vm.createContext(sandbox);vm.runInContext(SOURCE,ctx);const run=code=>vm.runInContext(code,ctx);
 const h={run,node,events,store,state:()=>JSON.parse(run('JSON.stringify(S)')),html:()=>node('app').innerHTML,
 act:(action,data={})=>{const values=JSON.stringify({action,...data});return run('onAction({target:{closest(){return {disabled:false,dataset:'+values+'}}}})')},
 input:(input,value)=>run('onInput({target:{dataset:{input:'+JSON.stringify(input)+'},value:'+JSON.stringify(value)+'}})'),
 load:file=>run('importProgress('+JSON.stringify({size:file.length,payload:file})+')')};
 return h;
}

function fresh(){const h=harness();h.run('S.settings.sound=false;S.settings.motion=false;save();prepareSession([QMAP.get("dress-1")],"dress","clothes","Przymierzalnia")');return h}
function part(h,key,item,color){h.act('dress-tab',{tab:key});h.act('dress-item',{part:key,item});h.act('dress-color',{part:key,color})}
test('three explicit steps; checking is available only after shoes',()=>{const h=fresh();assert.equal(h.state().game.answers[0].dressStep,'top');assert.match(h.html(),/Dalej: spodnie \/ spódnica/);assert.doesNotMatch(h.html(),/data-action="check"/);h.act('check');assert.equal(h.state().game.answers[0].firstCorrect,null);assert.equal(h.state().game.answers[0].attempts,0);h.act('dress-next');assert.equal(h.state().game.answers[0].dressStep,'bottom');assert.match(h.html(),/Dalej: buty/);assert.doesNotMatch(h.html(),/data-action="check"/);h.act('dress-next');assert.equal(h.state().game.answers[0].dressStep,'shoe');assert.match(h.html(),/Sprawdź cały strój/);assert.match(h.html(),/data-action="check"/)});
test('item then color changes only the chosen part, without premature advance',()=>{const h=fresh();for(const [key,item,color,svgPath] of [['top','shirt','red','M112 139c24'],['bottom','shorts','green','M110 240h79'],['shoe','shoes','purple','M111 336h33']]){const before=h.state().game.answers[0].draft;part(h,key,item,color);const r=h.state().game.answers[0];assert.equal(r.dressStep,key);assert.equal(r.draft[key],item);assert.equal(r.draft[key+'Color'],color);for(const other of ['top','bottom','shoe'].filter(x=>x!==key)){assert.equal(r.draft[other],before[other]);assert.equal(r.draft[other+'Color'],before[other+'Color'])}const actual=h.run('dressUI(qcur(),rec(),false)');const svgTag=[...actual.matchAll(/<path[^>]+>/g)].map(m=>m[0]).find(t=>t.includes(svgPath));assert.ok(svgTag);const hex=h.run('COLORS['+JSON.stringify(color)+']');assert.ok(svgTag.includes('fill="'+hex+'"'),'avatar updates '+key);}});
test('wrong full check: part tab unlocks color editing and preserves first score',()=>{const h=fresh();part(h,'top','hoodie','purple');h.act('dress-tab',{tab:'shoe'});h.act('check');let r=h.state().game.answers[0];assert.equal(r.checked,true);assert.equal(r.firstCorrect,false);assert.match(h.html(),/Popraw cały strój/);const first=r.firstAnswer;part(h,'bottom','shorts','black');r=h.state().game.answers[0];assert.equal(r.checked,false);assert.equal(r.firstCorrect,false);assert.deepEqual(r.firstAnswer,first);assert.equal(r.draft.bottomColor,'black');part(h,'shoe','trainers','red');h.act('check');r=h.state().game.answers[0];assert.equal(r.solved,true);assert.equal(r.firstCorrect,false);assert.equal(h.state().xp,4);assert.ok(h.state().mistakes['dress-1']);});
test('Popraw cały strój opens first incorrect part; subsequent question starts at top',()=>{const h=fresh();part(h,'top','hoodie','purple');h.act('dress-tab',{tab:'shoe'});h.act('check');h.act('retry-current');assert.equal(h.state().game.answers[0].dressStep,'bottom');assert.equal(h.state().game.answers[0].checked,false);assert.equal(h.state().game.answers[0].draft.topColor,'purple');h.run('prepareSession([QMAP.get("dress-0")],"dress","clothes","Nowy strój")');assert.equal(h.state().game.answers[0].dressStep,'top')});
test('cold restore keeps current step and all colors',()=>{const h=fresh();part(h,'bottom','trousers','orange');const before=h.state().game.answers[0];const restored=harness(h.store,'#przywroc-lekcje');assert.deepEqual(restored.state().game.answers[0],before);assert.equal(restored.state().game.answers[0].dressStep,'bottom');restored.act('dress-next');assert.equal(restored.state().game.answers[0].dressStep,'shoe');restored.act('dress-color',{part:'shoe',color:'green'});assert.equal(restored.state().game.answers[0].draft.bottomColor,'orange');assert.equal(restored.state().game.answers[0].draft.shoeColor,'green')});
test('legacy 1.0.0 checked save migrates and permits direct part correction',()=>{const h=fresh();part(h,'top','hoodie','purple');h.act('dress-tab',{tab:'shoe'});h.act('check');h.run('delete rec().dressStep;S.contentVersion="1.0.0";save()');const old=h.state();const restored=harness(h.store,'#przywroc-lekcje');let r=restored.state().game.answers[0];assert.equal(r.dressStep,'top');assert.equal(r.checked,true);assert.deepEqual(r.draft,old.game.answers[0].draft);assert.equal(r.firstCorrect,false);part(restored,'bottom','shorts','black');r=restored.state().game.answers[0];assert.equal(r.checked,false);assert.equal(r.draft.bottomColor,'black');assert.equal(r.firstCorrect,false);assert.deepEqual(r.firstAnswer,old.game.answers[0].firstAnswer);part(restored,'shoe','trainers','red');restored.act('check');assert.equal(restored.state().game.answers[0].solved,true);assert.equal(restored.state().xp,4)});
test('correct and revealed clothes remain immutable through part tabs',()=>{for(const reveal of [false,true]){const h=fresh();if(reveal){h.act('dress-tab',{tab:'shoe'});h.act('check');h.act('reveal')}else{const target=h.state().game.qs[0].target;for(const key of ['top','bottom','shoe'])part(h,key,target[key],target[key+'Color']);h.act('check')}const before=h.state().game.answers[0],xp=h.state().xp;for(const key of ['top','bottom','shoe']){h.act('dress-tab',{tab:key});h.act('dress-color',{part:key,color:'orange'});h.act('dress-item',{part:key,item:key==='top'?'jacket':key==='bottom'?'skirt':'shoes'})}h.act('retry-current');h.act('check');assert.deepEqual(h.state().game.answers[0].draft,before.draft);assert.equal(h.state().game.answers[0].firstCorrect,before.firstCorrect);assert.equal(h.state().xp,xp);assert.equal(h.state().game.answers[0].revealed,reveal)}});

test('current English clothing target follows each step and never the selected draft', () => {
  const h = harness();
  h.run('S.settings.sound=false;S.settings.motion=false;save()');
  const outfits = JSON.parse(h.run('JSON.stringify(QUESTION_BANK.filter(q => q.type === "dress"))'));
  assert.equal(outfits.length, 8, 'Test obejmuje wszystkie osiem docelowych strojów.');
  const steps = ['top', 'bottom', 'shoe'];
  const agreement = {
    'T-shirt':'is', hoodie:'is', shirt:'is', jacket:'is', jumper:'is', skirt:'is',
    jeans:'are', trousers:'are', shorts:'are', trainers:'are', shoes:'are'
  };
  const alternatives = {top:['shirt','hoodie'], bottom:['skirt','jeans'], shoe:['shoes','trainers']};
  function visibleTarget() {
    const matches = [...h.html().matchAll(/<([a-z][\w-]*)\b(?=[^>]*\bclass=["'](?:[^"']*\s)?dress-target(?:\s[^"']*)?["'])[^>]*>([\s\S]*?)<\/\1>/gi)];
    assert.equal(matches.length, 1, 'Aktywny krok ma dokładnie jedno polecenie .dress-target.');
    return matches[0][2].replace(/<[^>]*>/g, '').replace(/&(?:amp|lt|gt|quot|#39);/g,
      entity => ({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&#39;':String.fromCharCode(39)}[entity]))
      .replace(/\s+/g, ' ').trim();
  }
  for (const q of outfits) {
    const lines = q.context.split('\n');
    assert.equal(lines.length, 3, q.id + ': osobny cel dla góry, dołu i butów.');
    h.run('prepareSession([QMAP.get(' + JSON.stringify(q.id) + ')],"dress","clothes","Przymierzalnia")');
    for (const [index, key] of steps.entries()) {
      const colorKey = key + 'Color', expected = lines[index];
      assert.equal(expected, `My ${q.target[key]} ${agreement[q.target[key]]} ${q.target[colorKey]}.`,
        q.id + '/' + key + ': q.context zachowuje poprawne is/are oraz docelowy kolor.');
      h.act('dress-tab', {tab:key});
      assert.equal(h.state().game.answers[0].dressStep, key);
      assert.equal(visibleTarget(), expected, q.id + '/' + key + ': właściwy cel aktywnego kroku.');
      const differentItem = alternatives[key].find(item => item !== q.target[key]);
      h.act('dress-item', {part:key, item:differentItem});
      assert.equal(h.state().game.answers[0].draft[key], differentItem, 'Wybór ubrania rzeczywiście zmienił draft.');
      assert.equal(visibleTarget(), expected, q.id + '/' + key + ': zmiana ubrania nie zmienia polecenia.');
      const differentColor = ['orange','purple'].find(color => color !== q.target[colorKey]);
      h.act('dress-color', {part:key, color:differentColor});
      assert.equal(h.state().game.answers[0].draft[colorKey], differentColor, 'Wybór koloru rzeczywiście zmienił draft.');
      assert.equal(visibleTarget(), expected, q.id + '/' + key + ': zmiana koloru nie zmienia polecenia.');
    }
  }
});
