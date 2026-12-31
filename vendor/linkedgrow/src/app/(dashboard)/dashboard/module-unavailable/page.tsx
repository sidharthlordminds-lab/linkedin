import Link from "next/link";
import {ShieldOff} from "lucide-react";
export default function ModuleUnavailable(){return <div className="mx-auto max-w-xl p-8 pt-24 text-center"><ShieldOff className="mx-auto mb-6 h-12 w-12 text-orange-500"/><h1 className="text-3xl font-semibold">Module unavailable</h1><p className="my-4 text-muted-foreground">Your Super Admin has disabled this module for your role. Contact them if you need access.</p><Link href="/dashboard/settings" className="inline-flex rounded-xl border px-5 py-3">Go to account settings</Link></div>}
