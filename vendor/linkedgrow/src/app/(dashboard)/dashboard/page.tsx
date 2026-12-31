import {redirect} from "next/navigation";
import {auth} from "@/lib/auth";
export default async function DashboardPage(){
 const session=await auth();
 redirect(session?.user?.role==="super_admin"?"/dashboard/admin":"/dashboard/workspace");
}
