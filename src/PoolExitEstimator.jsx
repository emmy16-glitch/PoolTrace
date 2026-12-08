import React,{useMemo,useState} from "react";
import {WarningCircle,Calculator} from "@phosphor-icons/react";
import {estimatePoolExit} from "./services/liquidityStress.js";
import {formatUsd,formatPrice,formatTokenAmount} from "./services/geckoTerminal.js";
import "./pool-exit-estimator.css";

const SHORTCUTS=[1000,10000,50000];
export default function PoolExitEstimator({pool}){
  const [amount,setAmount]=useState("1000");
  const orderUsd=amount.trim()===""?null:Number(amount);
  const result=useMemo(()=>estimatePoolExit({
    liquidityUsd:pool?.liquidityUsd,
    orderUsd,
    baseTokenPriceUsd:pool?.priceUsd,
    quoteTokenPriceUsd:pool?.quoteTokenPriceUsd,
    quoteSymbol:pool?.quoteSymbol
  }),[pool?.liquidityUsd,pool?.priceUsd,pool?.quoteTokenPriceUsd,pool?.quoteSymbol,orderUsd]);
  const lowTvl=Number.isFinite(pool?.liquidityUsd)&&pool.liquidityUsd>0&&pool.liquidityUsd<10000;
  const severe=result?.priceImpactPct>25;
  const elevated=result?.priceImpactPct>5;
  const warning=lowTvl
    ?"Reported TVL is below $10,000. The depth estimate is highly unreliable for this pool."
    :severe
      ?"Extreme modeled impact: this hypothetical exit consumes a large share of the assumed quote-side reserve."
      :elevated
        ?"Elevated modeled impact: the hypothetical exit is large relative to the assumed quote-side reserve."
        :null;
  const invalidAmount=orderUsd!==null&&(!Number.isFinite(orderUsd)||orderUsd<=0||orderUsd>1e9);
  const missingAmount=orderUsd===null;
  return <article className="dashboard-panel pool-exit-estimator" aria-labelledby="pool-exit-title">
    <div className="panel-heading"><div><h2 id="pool-exit-title"><Calculator size={17}/> Exit-cost estimate</h2><p>What a hypothetical base-token sell could receive from this pool.</p></div></div>
    <div className="exit-estimator-controls">
      <label>Base-token sell value (USD)<input aria-label="Hypothetical exit amount in USD" type="number" min="1" max="1000000000" step="100" value={amount} onChange={event=>setAmount(event.target.value)} placeholder="Enter USD amount"/></label>
      <div className="exit-estimator-shortcuts" role="group" aria-label="Exit amount shortcuts">{SHORTCUTS.map(value=><button type="button" key={value} aria-pressed={orderUsd===value} onClick={()=>setAmount(String(value))}>${value.toLocaleString("en-US")}</button>)}</div>
    </div>
    {missingAmount?<p className="exit-estimator-empty">Enter an amount or choose $1k, $10k or $50k to estimate a hypothetical exit.</p>:invalidAmount?<p className="exit-estimator-empty" role="alert">Enter a positive amount up to $1 billion to calculate the model.</p>:!result?<p className="exit-estimator-empty">Estimate unavailable: the provider has not returned a positive TVL and base-token price for this pool. No zero or substitute reserve is assumed.</p>:<>
      <div className="exit-estimator-results">
        <div><span>Estimated received</span><strong>{result.receivedQuoteTokenAmount===null?formatUsd(result.outputQuoteValueUsd):formatTokenAmount(result.receivedQuoteTokenAmount)+" "+result.quoteSymbol}</strong><small>{result.receivedQuoteTokenAmount===null?"Quote-side USD equivalent · quote-token USD price unavailable":"Estimated quote-token amount"}</small></div>
        <div><span>Modeled price impact</span><strong className={severe?"is-severe":elevated?"is-elevated":""}>{result.priceImpactPct.toFixed(2)}%</strong><small>Against the assumed spot reserve</small></div>
        <div><span>Effective price vs spot</span><strong>{formatPrice(result.effectivePriceUsd)} / {pool.baseSymbol||"base"}</strong><small>Spot: {formatPrice(result.spotPriceUsd)} · after modeled impact</small></div>
      </div>
      {warning&&<p className={"exit-estimator-warning "+(severe?"is-severe":"is-elevated")} role="alert"><WarningCircle size={17}/>{warning}</p>}
    </>}
    <p className="exit-estimator-footnote">Estimate only: GeckoTerminal provides aggregate TVL, not both current token reserve balances. PoolTrace assumes a balanced 50/50 constant-product pool (x × y = k); concentrated, dynamic and imbalanced pools can differ materially. This is not a route quote, financial advice or a trade. PoolTrace never executes transactions.</p>
  </article>;
}
