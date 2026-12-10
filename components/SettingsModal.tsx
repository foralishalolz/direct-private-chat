
"use client";
import {useState,type FormEvent} from "react";
import {rpc} from "@/lib/supabase";
import {errorText} from "@/lib/types";
import {Modal,Spinner} from "./UI";
export default function SettingsModal({onClose,onSuccess}:{onClose:()=>void;onSuccess:()=>void}){
 const [code,setCode]=useState(""),[busy,setBusy]=useState(false),[invalid,setInvalid]=useState("");
 async function submit(e:FormEvent){e.preventDefault();if(busy)return;setBusy(true);try{if(!await rpc<boolean>("unlock_pro",{p_code:code}))throw new Error("Invalid password");onSuccess();onClose();}catch(e){setInvalid(errorText(e));}finally{setBusy(false);}}
 return <Modal title="Settings" onClose={onClose}><form className="settings-form" onSubmit={submit}><label><span>Pro password</span><input autoComplete="off" aria-label="Pro password" aria-invalid={!!invalid} title={invalid} type="password" inputMode="text" autoCapitalize="none" spellCheck={false} value={code} maxLength={64} onChange={e=>{setCode(e.target.value);setInvalid("");}} required/></label>{invalid&&<p className="error" role="alert">{invalid}</p>}<button className="primary full" aria-label="Submit" disabled={busy||!code.trim()}>{busy?<Spinner/>:"Submit"}</button></form></Modal>;
}

