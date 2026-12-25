import { rolePage } from "@/src/components/role-page";
import { Dashboard } from "@/src/components/teacher/dashboard";
import { PageSkeleton, ListSkeleton } from "@/src/components/skeleton";

export default rolePage("teacher", Dashboard, <PageSkeleton><ListSkeleton filter filters /></PageSkeleton>);
