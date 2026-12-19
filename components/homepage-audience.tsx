"use client";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";
import { HOME_LAB_TARGETS } from "@/lib/homepage-lab-navigation";

export function HomepageAudience({ visitor, member }: { visitor: ReactNode; member: ReactNode }) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let mounted = true, changed = false;
    const client = getSupabaseClient();
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      changed = true;
      if (mounted) setActive(Boolean(session));
    });
    void client.auth.getSession().then(({ data: result }) => {
      if (mounted && !changed) setActive(Boolean(result.session));
    }).catch(() => { /* Keep the public home available without a session. */ });
    return () => { mounted = false; data.subscription.unsubscribe(); };
  }, []);
  return active ? member : visitor;
}

const tools = [["Analyzer","/review"],["Visual Replay Lab","/poker-hand-replayer"],["Equity Lab","/poker-equity-calculator"],["What-If Lab (sample)",HOME_LAB_TARGETS["what-if"]],["Personal Training","/progress"],["Daily Challenge","/daily"],["Free Poker Tools","/tools"]];
const guides = [["Hand review guide","/blog/how-to-review-poker-hands"],["Hand history","/hand-history-review"],["About","/about"],["FAQ","#homepage-faq"]];
function MenuLink({ href, label, onClick }: { href: string; label: string; onClick: () => void }) {
  return href.startsWith("#")
    ? <a href={href} onClick={onClick}>{label}</a>
    : <Link href={href} onClick={onClick}>{label}</Link>;
}
function ArrowDown(){return <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="m2 4 4 4 4-4" /></svg>;}
function closeDesktop(){document.querySelectorAll<HTMLDetailsElement>(".kx-main-nav details[open]").forEach((d)=>{d.open=false;});}
export function GuestHeader() {
  const [open,setOpen]=useState(false);
  useEffect(()=>{
    const close=(e:PointerEvent)=>{if(e.target instanceof Element&&!e.target.closest(".kx-main-nav")) closeDesktop();};
    document.addEventListener("pointerdown",close);
    return ()=>document.removeEventListener("pointerdown",close);
  },[]);
  return <header className="kx-header" onKeyDown={(e)=>{
    if(e.key!=="Escape") return;
    if(open){setOpen(false);e.currentTarget.querySelector<HTMLButtonElement>(".kx-menu-toggle")?.focus();}
    const detail=e.currentTarget.querySelector<HTMLDetailsElement>("details[open]");
    if(detail){detail.open=false;detail.querySelector("summary")?.focus();}
  }}>
    <div className="kx-inner kx-head-row">
      <Link className="kx-brand" href="/" aria-label="Kevixo home"><Image src="/brand/kevixo-icon.svg" alt="" width={36} height={36} priority /><span>Kevixo</span></Link>
      <nav className="kx-main-nav" aria-label="Main navigation">
        {[["Tools",tools],["Guides",guides]].map(([label,items])=><details key={String(label)} name="kevixo-home-menu"><summary>{String(label)} <ArrowDown /></summary><div className="kx-flyout">{(items as string[][]).map(([text,href])=><MenuLink key={href} href={href} label={text} onClick={closeDesktop} />)}</div></details>)}
        <Link href="/blog">Blog</Link><Link href="/pricing">Pricing</Link>
      </nav>
      <div className="kx-header-actions">
        <Link className="kx-button kx-outline" href="/login">Log in</Link>
        <Link className="kx-button kx-gold kx-header-cta" href="/review">Analyze Free</Link>
        <button className="kx-menu-toggle" type="button" aria-label={open?"Close menu":"Open menu"} aria-controls="home-mobile-nav" aria-expanded={open} onClick={()=>setOpen(!open)}>
          <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d={open?"M5 5l14 14M19 5L5 19":"M3 6h18M3 12h18M3 18h18"} /></svg>
        </button>
      </div>
    </div>
    <nav className="kx-inner kx-mobile-nav" id="home-mobile-nav" aria-label="Mobile navigation" hidden={!open}>
      {[["Tools",tools],["Guides & account",[...guides,["Blog","/blog"],["Pricing","/pricing"],["Sign up","/signup"]]]].map(([label,items])=><section key={String(label)}><p>{String(label)}</p><div>{(items as string[][]).map(([text,href])=><MenuLink key={href} href={href} label={text} onClick={()=>setOpen(false)} />)}</div></section>)}
    </nav>
  </header>;
}
