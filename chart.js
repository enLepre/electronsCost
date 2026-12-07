/* Shared, responsive chart. Supports negative net cost after coproduct credits. */
'use strict';
const ElectronChart = (() => {
  const fmt=n=>n===0?'0':Number(n.toPrecision(3)).toLocaleString('en-US',{maximumSignificantDigits:3}).replaceAll(',', ' ');
  function draw(chart,s,r,max){
    const w=Math.max(320,chart.clientWidth||650),h=320,left=54,right=108,top=42,bottom=48;
    chart.setAttribute('viewBox',`0 0 ${w} ${h}`);
    chart._plot={left,width:w-left-right};
    const low=Math.min(0,-r.coproductCredit,r.electrical),high=Math.max(0,r.chemical,r.slope*max-r.coproductCredit,r.slope*max);
    const peak=Math.max(Math.abs(low),Math.abs(high),1e-12)*1000;
    const raw=peak/4,power=10**Math.floor(Math.log10(raw));
    const step=([1,2,2.5,5,10].find(n=>n*power>=raw)||10)*power;
    const ymin=Math.floor(low*1000/step)*step,ymax=Math.max(ymin+step,Math.ceil(high*1000/step)*step);
    const x=v=>left+v/max*(w-left-right),y=milli=>h-bottom-(milli-ymin)/(ymax-ymin)*(h-top-bottom);
    let svg=`<title id="chart-title">Electron cost versus cell voltage</title><desc id="${chart.id==='chart'?'chart-desc':'chart-description'}">At ${fmt(s.voltage)} volts, gross electricity costs ${fmt(r.electricalGross)} dollars per mole of useful electron equivalents, coproduct credit is ${fmt(r.coproductCredit)}, net electricity cost is ${fmt(r.electrical)}, and the chemical reagent costs ${fmt(r.chemical)}. ${r.breakEven===null?'No unique break-even voltage.':'Break-even '+fmt(r.breakEven)+' V.'}</desc>`;
    for(let value=ymin;value<=ymax+step*.001;value+=step){
      const c=value/1000;
      svg+=`<line class="grid" x1="${left}" x2="${w-right}" y1="${y(value)}" y2="${y(value)}"/><text x="${left-9}" y="${y(value)+4}" text-anchor="end">${fmt(value)}</text>`;
    }
    for(let i=0;i<=4;i++)svg+=`<text x="${x(max*i/4)}" y="${h-bottom+24}" text-anchor="middle">${fmt(max*i/4)}</text>`;
    svg+=`<path class="chemical-line" d="M ${x(0)} ${y(r.chemical*1000)} L ${x(max)} ${y(r.chemical*1000)}"/>`;
    if(r.coproductCredit)svg+=`<path class="gross-electric-line" d="M ${x(0)} ${y(0)} L ${x(max)} ${y(r.slope*max*1000)}"/>`;
    svg+=`<path class="electric-line" d="M ${x(0)} ${y(-r.coproductCredit*1000)} L ${x(max)} ${y((r.slope*max-r.coproductCredit)*1000)}"/>`;
    const cy=y(r.chemical*1000),ey=y((r.slope*max-r.coproductCredit)*1000),close=Math.abs(cy-ey)<22;
    const chemicalLabel=cy+(close?(cy>=ey?14:-10):4),electricLabel=ey+(close?(cy>=ey?-10:14):4);
    svg+=`<text class="chemical-label" x="${x(max)+8}" y="${chemicalLabel}">Reagent</text><text class="electric-label" x="${x(max)+8}" y="${electricLabel}">${r.coproductCredit?'Electricity net':'Electricity'}</text>`;
    if(r.coproductCredit)svg+=`<text class="electric-label" x="${x(max)+8}" y="${Math.max(top+12,y(r.slope*max*1000)-8)}" opacity=".65">Gross power</text>`;
    if(s.voltage<=max){
      svg+=`<line class="selection-line" x1="${x(s.voltage)}" x2="${x(s.voltage)}" y1="${top}" y2="${h-bottom}"/>`;
      for(const [cost,color] of [[r.electrical,'--electric'],[r.chemical,'--chem']])svg+=`<circle cx="${x(s.voltage)}" cy="${y(cost*1000)}" r="4" fill="var(${color})"/>`;
    }
    if(r.breakEven!==null&&r.breakEven<=max){
      const bx=x(r.breakEven),by=y(r.chemical*1000),lx=Math.max(left+65,Math.min(w-right-65,bx));
      svg+=`<circle cx="${bx}" cy="${by}" r="5" fill="var(--paper)" stroke="var(--ink)" stroke-width="1.5"/><text class="crossing-label" x="${lx}" y="${Math.max(18,by-18)}" text-anchor="middle">break-even ${fmt(r.breakEven)} V</text>`;
    }
    svg+=`<text x="${(w+left-right)/2}" y="${h-5}" text-anchor="middle">Cell voltage (V)</text>`;
    chart.innerHTML=svg;
  }
  return {draw};
})();
