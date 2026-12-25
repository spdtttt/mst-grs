import { rolePage } from "@/src/components/role-page";
import { WaitingList } from "@/src/components/acdm/waiting-list";
import { PageSkeleton, ListSkeleton } from "@/src/components/skeleton";

export default rolePage("academic", WaitingList, <PageSkeleton><ListSkeleton filters /></PageSkeleton>);
