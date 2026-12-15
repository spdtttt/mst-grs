import { rolePage } from "@/src/components/role-page";
import { History } from "@/src/components/acdm/history";
import { PageSkeleton, TableSkeleton } from "@/src/components/skeleton";

export default rolePage("academic", History, <PageSkeleton><TableSkeleton /></PageSkeleton>);
