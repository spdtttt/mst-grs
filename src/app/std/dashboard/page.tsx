import { rolePage } from "@/src/components/role-page";
import Dashboard from "@/src/components/student/dashboard";
import { PageSkeleton, ListSkeleton } from "@/src/components/skeleton";

export default rolePage("student", Dashboard, <PageSkeleton><ListSkeleton filter /></PageSkeleton>)