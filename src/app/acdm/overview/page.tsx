import { rolePage } from "@/src/components/role-page";
import { Overview } from "@/src/components/acdm/overview";
import { PageSkeleton, StatsSkeleton } from "@/src/components/skeleton";

export default rolePage("academic", Overview, <PageSkeleton><StatsSkeleton /></PageSkeleton>);
