import type {Metadata} from "next";
import {notFound} from "next/navigation";
import {pilotConfigured} from "@/services/ai-pilot";
import {PilotConsole} from "./pilot-console";

export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Private AI Practice Pilot",robots:{index:false,follow:false}};

export default function PilotPage(){
  if(!pilotConfigured())notFound();
  return <PilotConsole/>;
}
