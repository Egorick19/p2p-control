const BANKS=[{id:"tbank",name:"Т-БАНК",opening:8000},{id:"sber",name:"СБЕРБАНК",opening:7000},{id:"alfa",name:"АЛЬФА-БАНК",opening:5000}];
const fmt=(n,d=2)=>Number(n||0).toLocaleString("ru-RU",{minimumFractionDigits:d,maximumFractionDigits:d});
const rub=n=>fmt(n,2)+" ₽", usdt=n=>fmt(n,6)+" USDT";
const dayKey=v=>new Date(v).toLocaleDateString("en-CA");
const nowLocal=()=>{const d=new Date();d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,16)};
function calc(deals,adjustments,exchangeOps,rate){
 let banks=Object.fromEntries(BANKS.map(b=>[b.id,{...b,balance:b.opening,ops:0,turnover:0,profit:0}]));
 let inventory=0,cost=0,realized=0,turnover=0,tradeCount=0;const events=[];
 const items=[...deals.filter(x=>x.status==="completed").map(x=>({...x,kind:"deal"})),...adjustments.map(x=>({...x,kind:"bankadj"})),...exchangeOps.map(x=>({...x,kind:"exchange"}))].sort((a,b)=>new Date(a.date)-new Date(b.date));
 for(const x of items){
  if(x.kind==="deal"){
   const b=banks[x.bank];if(!b)continue;const fee=+x.fee||0, rubAmt=+x.rub||0, qty=+x.usdt||0;
   b.ops++;b.turnover+=rubAmt;turnover+=rubAmt;tradeCount++;
   if(x.type==="buy"){
    const netQty=qty-(x.feeCurrency==="USDT"?fee:0), totalCost=rubAmt+(x.feeCurrency==="RUB"?fee:0);
    b.balance-=totalCost;if(netQty>0){inventory+=netQty;cost+=totalCost}
   }else{
    const disposed=qty+(x.feeCurrency==="USDT"?fee:0), proceeds=rubAmt-(x.feeCurrency==="RUB"?fee:0);
    const unit=inventory>0?cost/inventory:0, basis=unit*disposed;
    inventory-=disposed;cost-=basis;b.balance+=proceeds;const p=proceeds-basis;realized+=p;b.profit+=p;
   }
  }else if(x.kind==="bankadj"){if(banks[x.bank])banks[x.bank].balance+=+x.delta||0}
  else {const q=+x.qty||0;if(q>0){inventory+=q;cost+=q*(+x.unitCost||0)}else if(q<0){const u=inventory>0?cost/inventory:0;const removed=Math.min(inventory,Math.abs(q));inventory-=removed;cost-=removed*u}}
  events.push(x);
 }
 // Correct tiny floating point residue
 if(inventory<1e-8){inventory=0;cost=0}
 const bankTotal=Object.values(banks).reduce((s,b)=>s+b.balance,0),exchangeValue=inventory*rate,capital=bankTotal+exchangeValue;
 const unrealized=exchangeValue-cost;
 return {banks,inventory,cost,realized,unrealized,capital,bankTotal,exchangeValue,turnover,tradeCount,events};
}
function profitFor(deals,from,to){return deals.filter(x=>x.status==="completed"&&x.type==="sell"&&new Date(x.date)>=from&&new Date(x.date)<=to).reduce((s,x)=>s+(+x.realizedProfit||0),0)}
function enrichDeals(deals,adjustments,exchangeOps){
 let inv=0,cost=0;const profitById={};
 const events=[...deals.map(x=>({...x,kind:"deal"})),...exchangeOps.map(x=>({...x,kind:"exchange"}))].sort((a,b)=>new Date(a.date)-new Date(b.date));
 for(const x of events){
  if(x.kind==="exchange"){
   const q=+x.qty||0;if(q>0){inv+=q;cost+=q*(+x.unitCost||0)}else if(q<0){const u=inv>0?cost/inv:0,rm=Math.min(inv,Math.abs(q));inv-=rm;cost-=rm*u}
   continue;
  }
  if(x.status!=="completed"){profitById[x.id]=0;continue}
  const fee=+x.fee||0,q=+x.usdt||0,r=+x.rub||0;
  if(x.type==="buy"){const net=q-(x.feeCurrency==="USDT"?fee:0),c=r+(x.feeCurrency==="RUB"?fee:0);if(net>0){inv+=net;cost+=c}}
  else {const disposed=q+(x.feeCurrency==="USDT"?fee:0),proceeds=r-(x.feeCurrency==="RUB"?fee:0),unit=inv>0?cost/inv:0,basis=unit*disposed;inv-=disposed;cost-=basis;profitById[x.id]=proceeds-basis}
 }
 return deals.map(x=>({...x,realizedProfit:profitById[x.id]||0}));
}
