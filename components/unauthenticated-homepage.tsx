import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnalyticsLink } from "@/components/analytics-link";
import { GuestHeader } from "@/components/homepage-audience";
import { PokerReplayLab } from "@/components/poker-replay-lab";
import { SiteFooter } from "@/components/site-footer";
import { demoHands } from "@/lib/demo-hands";
import { blogArticles } from "@/lib/blog";
import { HOME_LAB_TARGETS } from "@/lib/homepage-lab-navigation";
const base="/homepage-v11/";
const tools=[
 ["Visual Replay Lab","Replay hands step by step with a clear, visual timeline.",HOME_LAB_TARGETS.replay,"tool-replay"],
 ["Equity Lab","Compare hand equity across different ranges.","/poker-equity-calculator","tool-equity"],
 ["What-If Lab","Explore alternative cards and see how the hand could play out.",HOME_LAB_TARGETS["what-if"],"tool-alternatives"],
 ["Personal Training","A structured training plan to build your skills consistently.","/progress","tool-training"],
 ["Daily Challenge","A new poker problem each day to keep improving.","/daily","tool-daily"],
] as const;
const articles=[
 ["how-to-review-poker-hands","article-review"],["gto-poker-strategy",null],["top-pair-facing-turn-raise","article-turn"]
] as const;
const shape={
  arrow:"M3 12h17m-7-6 7 6-7 6", play:"M5 3v17l14-8z", down:"m4 8 8 8 8-8", clock:"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v5l3 2",
  upload:"M5 18a5 5 0 0 1-1-9 7 7 0 0 1 14-1 5 5 0 0 1 1 10M12 23V11m-4 4 4-4 4 4",
  replay:"M2 4h20v16H2zM6 4v16M18 4v16M2 9h4m-4 5h4m12-5h4m-4 5h4m-12-6v8l6-4z",
  stack:"m2 8 10-5 10 5-10 5-10-5zm0 5 10 5 10-5m-20 5 10 5 10-5"
};
function Icon({type}:{type:keyof typeof shape}){return <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round"><path d={shape[type]} /></svg>;}
export function UnauthenticatedHomepage({faq,resources}:{faq:ReactNode;resources:ReactNode}){
 return <main className="kx-home">
  <GuestHeader />
  <section className="kx-hero">
   <div className="kx-inner kx-hero-grid">
    <div className="kx-copy">
     <p className="kx-eyebrow">Professional Poker Analysis &amp; Training</p>
     <h1>Analyze. Learn.<br /> Improve.</h1>
     <p className="kx-subhead">Review poker hands, explore equity, and practice decisions away from the table.</p>
     <div className="kx-hero-actions">
      <AnalyticsLink className="kx-button kx-gold" href="/review" event="analyze_button_clicked">Analyze Free <Icon type="arrow" /></AnalyticsLink>
      <a href={HOME_LAB_TARGETS.replay} className="kx-button kx-outline"><Icon type="play" /> Try a sample hand</a>
     </div>
     <p className="kx-free">Free to try · No signup required</p>
    </div>
    <div className="kx-sample" id={HOME_LAB_TARGETS.replay.slice(1)} tabIndex={-1}>
     <span id={HOME_LAB_TARGETS.equity.slice(1)} className="kx-mode-anchor" aria-hidden="true" />
     <span id={HOME_LAB_TARGETS["what-if"].slice(1)} className="kx-mode-anchor" aria-hidden="true" />
     <div className="kx-sample-screen">
      <div className="kx-sample-label"><Image src="/brand/kevixo-icon.svg" width={20} height={20} alt="" /><span>Kevixo</span><small>Sample hand</small></div>
      <PokerReplayLab handHistory={demoHands[0].hand} source="demo" homeDemo linkedHomeModes />
     </div>
     <div className="kx-laptop-base" aria-hidden="true" />
    </div>
   </div>
  </section>
  <section id="study-tools" className="kx-study">
   <div className="kx-inner"><h2 className="kx-section-title">Poker study tools</h2>
    <ul className="kx-tool-grid">{tools.map(([title,text,href,art])=>{
     const ToolLink = href.startsWith("#") ? "a" : Link;
     return <li key={title}><ToolLink className="kx-tool" href={href}>
       <Image src={base+art+".webp"} width={192} height={116} sizes="(max-width: 700px) 45vw, 200px" alt="" />
       <div><h3>{title}</h3><p>{text}</p><span className="kx-tool-open" aria-hidden="true">Open tool <Icon type="arrow" /></span></div>
     </ToolLink></li>;
    })}</ul>
   </div>
  </section>
  <section className="kx-how" aria-label="Study at your own pace"><div className="kx-inner"><h2>Study at your own pace</h2>
   <ul>{([["upload","Import a hand","/review"],["replay","Replay each street",HOME_LAB_TARGETS.replay],["stack","Test alternatives",HOME_LAB_TARGETS["what-if"]]] as const).map(([icon,label,href])=>{const StepLink = href.startsWith("#") ? "a" : Link;return <li key={label}><StepLink href={href}><Icon type={icon}/>{label}<Icon type="arrow"/></StepLink></li>;})}</ul>
  </div></section>
  <section className="kx-editorial"><div className="kx-inner">
   <div className="kx-editorial-heading"><h2>From the Kevixo blog</h2><Link href="/blog">View all<span> articles</span> <Icon type="arrow"/></Link></div>
   <ul className="kx-blog-grid">{articles.map(([slug,art])=>{
    const article=blogArticles.find((entry)=>entry.slug===slug);
    if(!article)return null;
    return <li key={slug}><Link className="kx-article" href={`/blog/${slug}`}>
      {art?<Image src={base+art+".webp"} width={480} height={218} sizes="(max-width: 700px) 44vw, 360px" alt="" />:<div className="kx-range-art" aria-hidden="true"><div><span>Strategy notebook</span><div className="kx-range-grid">{Array.from({length:36},(_,i)=><i key={i} data-active={(i%6+Math.floor(i/6)*2)%9<4}/>)}</div><small>Range &amp; frequency · concept diagram</small></div></div>}
      <div className="kx-article-text"><h3>{article.title}</h3><p><Icon type="clock"/>{article.readingTime}</p></div>
    </Link></li>;
   })}</ul>
   <div className="kx-closer"><details id="homepage-faq" className="kx-resource"><summary>FAQ <Icon type="down"/></summary><div className="kx-legacy-info">{faq}</div></details>
   <div className="kx-after-blog"><Link href="/tools">Explore free tools <Icon type="arrow"/></Link><details className="kx-resource kx-extra"><summary>Site information <Icon type="down"/></summary><div className="kx-legacy-info">{resources}</div></details></div>
   </div>
  </div></section>
  <section className="kx-conversion" aria-label="Analyze a hand"><div className="kx-inner">
   <div><h2>Ready to review your own hand?</h2><p>Start with one decision. Free to try, no signup required.</p></div>
   <AnalyticsLink className="kx-button kx-gold" href="/review" event="analyze_button_clicked">Analyze Free <Icon type="arrow" /></AnalyticsLink>
  </div></section>
  <div className="kx-footer">
   <div className="kx-inner kx-footer-lead">
    <Link href="/" className="kx-brand" aria-label="Kevixo home"><Image src="/brand/kevixo-icon.svg" alt="" width={36} height={36} /><span>Kevixo</span></Link>
    <p>Kevixo is a professional poker analysis and training platform, not a gambling platform.</p>
    <nav aria-label="Homepage footer shortcuts"><Link href="/about">About</Link><Link href="/tools">Free tools</Link><Link href="#homepage-faq">FAQ</Link><Link href="/signup">Sign up</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></nav>
   </div>
   <SiteFooter />
  </div>
 </main>;
}
