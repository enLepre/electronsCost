'use strict';
const el=id=>document.getElementById(id);
const format=(n,digits=4)=>n===0?'0':Math.abs(n)<.0001||Math.abs(n)>=1e6?n.toExponential(3):n.toLocaleString('en-US',{maximumSignificantDigits:digits}).replaceAll(',', ' ');
const defaultReagent=REAGENTS.find(r=>r.id==='h2-green'),defaultEnergy=ENERGY.find(e=>e.id==='solar');
const emptyScenario=()=>({reagent:'',energy:'',price:defaultReagent.price,mass:defaultReagent.mass,electrons:defaultReagent.n,utilization:100,tariff:defaultEnergy.tariff,voltage:1,faradaic:100,supply:100,amount:1,legacy:false,plotMax:5,coproduct:'none'});
const sharedScenario=ShareLinks.isShared(location.hash)?ScenarioNav.read():null;
if(!sharedScenario)ScenarioNav.clear();
let scenario=sharedScenario||emptyScenario();
for(const [id,items] of [['reagent',REAGENTS],['energy',ENERGY],['coproduct',COPRODUCTS]])for(const item of items){
  const option=document.createElement('option');option.value=item.id;option.textContent=item.name;el(id).append(option);
}
function price(target,value,unit){
  const output=el(target);output.replaceChildren();
  output.hidden=value===null;
  if(value===null)return;
  const strong=document.createElement('strong');strong.textContent=format(value);
  const small=document.createElement('small');small.textContent=unit;
  output.append(strong,small);
}
function render(){
  EnergyChoices.sync(scenario);el('reagent').value=scenario.reagent;
  el('coproduct-toggle').checked=scenario.coproduct!=='none';
  el('coproduct').value=scenario.coproduct==='none'?'h2-grey':scenario.coproduct;
  el('coproduct').disabled=!el('coproduct-toggle').checked;
  window.SourceDropdowns?.sync();
  const slider=el('voltage-slider');
  const max=Math.max(scenario.plotMax,scenario.voltage,.01);
  el('max-voltage').value=max;slider.max=max;slider.step='any';slider.value=scenario.voltage;
  el('voltage-value').textContent=format(scenario.voltage)+' V';
  slider.setAttribute('aria-valuetext',format(scenario.voltage)+' volts');
  const ready=!!(scenario.reagent&&scenario.energy);
  el('voltage-comparison').hidden=!ready;
  el('center-break-even').disabled=!ready;
  el('example-footer').hidden=ready;
  el('share-comparison').disabled=!ready;
  el('download-result').disabled=!ready;
  el('share-status').textContent='';
  el('share-fallback').hidden=true;
  el('metric-control').hidden=!scenario.energy;
  slider.disabled=!ready;el('graph-area').hidden=!ready;el('simple-error').hidden=true;
  price('chemical-price',scenario.reagent?scenario.price*scenario.mass/(1000*scenario.electrons*scenario.utilization/100):null,'USD / mol e⁻');
  price('energy-price',scenario.energy?ElectronModel.calculate(scenario).electrical:null,'USD / mol e⁻');
  el('tariff-price').textContent=scenario.energy?format(scenario.tariff)+' USD / kWh':'';
  el('tariff-price').hidden=!scenario.energy;
  el('reagent-mass-price').textContent=scenario.reagent?format(scenario.price)+' USD / kg':'';
  el('reagent-mass-price').hidden=!scenario.reagent;
  if(!ready){el('comparison-status').textContent='';return;}
  try{
    const result=ElectronModel.calculate(scenario);
    if(!ScenarioNav.valid(scenario))throw new Error('Check the inputs on the Details page.');
    price('chemical-price',result.chemical,'USD / mol e⁻');
    price('energy-price',result.electrical,'USD / mol e⁻');
    el('coproduct-note').textContent=result.coproductCredit?'Gross electricity $'+format(result.electricalGross)+' − credit $'+format(result.coproductCredit)+' per mol e⁻. '+(COPRODUCTS.find(item=>item.id===scenario.coproduct)?.note||'')+' Assumes 100% product yield.':'Select an ideal product-value credit from the reagent dataset.';
    const low=Math.min(Math.abs(result.chemical),Math.abs(result.electrical)),high=Math.max(Math.abs(result.chemical),Math.abs(result.electrical));
    const verdict=result.winner==='equal'?'The costs are equal':result.electrical<0?'The coproduct credit exceeds electricity cost; net cost is negative':(result.winner==='electricity'?'Electricity':'The chemical reagent')+(low===0?' has zero cost':' is ~'+format(high/low,2)+'× cheaper');
    el('center-break-even').disabled=result.breakEven===null||!Number.isFinite(result.breakEven);
    el('center-break-even').title=el('center-break-even').disabled?'No finite, unique break-even voltage':'Set voltage to the break-even point';
    el('comparison-status').textContent=verdict+' at '+format(scenario.voltage)+' V';
    ScenarioNav.save(scenario);draw(result,max);
  }catch(e){el('graph-area').hidden=true;slider.disabled=true;el('comparison-status').textContent='';el('simple-error').hidden=false;el('simple-error').textContent=e.message;}
}
function selectBreakEven(){
  if(!scenario.reagent||!scenario.energy)return;
  const result=ElectronModel.calculate(scenario),voltage=result.breakEven;
  if(voltage===null||!Number.isFinite(voltage))return;
  // Leave room beyond the crossing and keep the maximum easy to read.
  const padded=voltage*1.25;
  const unit=padded>0?10**Math.floor(Math.log10(padded)):1;
  const max=Math.max(5,Math.ceil(padded/unit)*unit);
  if(!Number.isFinite(max)||!Number.isFinite(result.slope*max*1000))return;
  scenario.voltage=voltage;scenario.plotMax=max;
  el('max-voltage').setAttribute('aria-invalid','false');
}
function draw(r,max){ElectronChart.draw(el('comparison-chart'),scenario,r,max);}
function leavePreviousBreakEven(){
  if(!scenario.reagent||!scenario.energy)return;
  const previous=ElectronModel.calculate(scenario).breakEven;
  // Older versions moved the slider to break-even whenever a source changed.
  // If that saved voltage is still selected, return to the normal 1 V comparison.
  if(previous!==null&&Math.abs(scenario.voltage-previous)<=1e-9*Math.max(1,Math.abs(previous)))scenario.voltage=1;
}
el('reagent').addEventListener('change',()=>{
  leavePreviousBreakEven();
  const r=REAGENTS.find(r=>r.id===el('reagent').value);scenario.reagent=r.id;
  scenario.price=r.price;scenario.mass=scenario.legacy?r.legacyMass??r.mass:r.mass;scenario.electrons=scenario.legacy?r.legacyN??r.n:r.n;
  if(r.id==='custom'){openCustom();return;}render();
});
el('valcoe').addEventListener('change',()=>{
  leavePreviousBreakEven();
  const previous=scenario.energy,mode=el('valcoe').checked?'valcoe':'lcoe';
  scenario=EnergyChoices.switchMetric(scenario,mode);
  el('metric-status').textContent=mode==='valcoe'&&previous!=='custom'&&!scenario.energy.startsWith(previous+'-')?'This source has no verified VALCOE. Solar PV has been selected.':'';
  render();
});
el('energy').addEventListener('change',()=>{
  leavePreviousBreakEven();
  el('metric-status').textContent='';
  const mode=el('valcoe').checked?'valcoe':'lcoe';
  const e=ENERGY.find(e=>e.id===el('energy').value);scenario.energy=e.id;scenario.tariff=e.tariff;if(e.id==='custom')scenario.energyMetric=mode;else delete scenario.energyMetric;
  if(e.id==='custom'){openCustom();return;}render();
});
function openCustom(){
  // The detailed editor needs a complete scenario; the unchosen side starts with its documented default.
  const s={...scenario,reagent:scenario.reagent||defaultReagent.id,energy:scenario.energy||defaultEnergy.id};
  if(!scenario.reagent){const r=defaultReagent;s.price=r.price;s.mass=r.mass;s.electrons=r.n;}
  if(!scenario.energy)s.tariff=defaultEnergy.tariff;
  ScenarioNav.save(s);location.href=ShareLinks.url(s,new URL('details.html',location.href)).href;
}
el('coproduct-toggle').addEventListener('change',()=>{
  if(el('coproduct-toggle').checked&&scenario.coproduct==='none')scenario.coproduct=el('coproduct').value||'h2-grey';
  else if(!el('coproduct-toggle').checked)scenario.coproduct='none';
  el('coproduct').disabled=!el('coproduct-toggle').checked;render();
});
el('coproduct').addEventListener('change',()=>{if(el('coproduct-toggle').checked){scenario.coproduct=el('coproduct').value;render();}});
el('voltage-slider').addEventListener('input',()=>{scenario.voltage=Number(el('voltage-slider').value);render();});
const chart=el('comparison-chart');
function position(event){
  const point=chart.createSVGPoint();point.x=event.clientX;point.y=event.clientY;
  const p=point.matrixTransform(chart.getScreenCTM().inverse());
  const max=Number(el('voltage-slider').max);
  scenario.voltage=Math.max(0,Math.min(max,(p.x-chart._plot.left)/chart._plot.width*max));render();
}
chart.addEventListener('pointerdown',e=>{if(e.button!==0)return;chart.setPointerCapture(e.pointerId);position(e);});
chart.addEventListener('pointermove',e=>{if(chart.hasPointerCapture(e.pointerId))position(e);});
chart.addEventListener('pointerup',e=>{if(chart.hasPointerCapture(e.pointerId))chart.releasePointerCapture(e.pointerId);});
window.addEventListener('hashchange',()=>{const s=ScenarioNav.read();if(s){scenario=s;render();}});
render();
if(ShareLinks.isShared(location.hash)&&!ScenarioNav.read()){el('simple-error').hidden=false;el('simple-error').textContent='This comparison link is invalid. Choose your sources to begin.';}

el('max-voltage').addEventListener('input',()=>{
  const value=Number(el('max-voltage').value);
  if(!Number.isFinite(value)||value<.01||!Number.isFinite(ElectronModel.calculate(scenario).slope*value)){
    el('max-voltage').setAttribute('aria-invalid','true');
    el('simple-error').hidden=false;el('simple-error').textContent='Enter a finite max V of at least 0.01.';return;
  }
  el('max-voltage').setAttribute('aria-invalid','false');
  scenario.plotMax=value;scenario.voltage=Math.min(scenario.voltage,value);render();
});
window.addEventListener('resize',()=>render());

el('start-over').addEventListener('click',()=>{
  ScenarioNav.clear();
  history.replaceState(null,'',location.pathname);
  scenario=emptyScenario();
  el('metric-status').textContent='';
  el('max-voltage').setAttribute('aria-invalid','false');
  render();
});

el('share-comparison').addEventListener('click',async()=>{
  if(!ScenarioNav.valid(scenario))return;
  const url=ShareLinks.url(scenario,location.href);
  try{
    await navigator.clipboard.writeText(url.href);
    el('share-status').textContent='Link copied';
  }catch{
    el('share-fallback').hidden=false;el('share-url').value=url.href;el('share-url').focus();el('share-url').select();
    el('share-status').textContent='Copy the link below';
  }
});

el('download-result').addEventListener('click',async()=>{
  if(!ScenarioNav.valid(scenario))return;
  const snapshot={...scenario};
  try{await ResultImage.download(snapshot);el('share-status').textContent='Result image downloaded';}
  catch{el('share-status').textContent='Could not download image. Please try again.';}
});

el('try-example').addEventListener('click',()=>{
  ScenarioNav.clear();
  history.replaceState(null,'',location.pathname);
  scenario={...emptyScenario(),reagent:defaultReagent.id,energy:defaultEnergy.id};
  el('metric-status').textContent='';
  el('max-voltage').setAttribute('aria-invalid','false');
  render();
});

el('center-break-even').addEventListener('click',()=>{selectBreakEven();render();});
