import { rolePage } from "@/src/components/role-page";
import { Records } from "@/src/components/acdm/records";
import { PageSkeleton, TableSkeleton } from "@/src/components/skeleton";

export default rolePage("academic", Records, <PageSkeleton><TableSkeleton /></PageSkeleton>);
