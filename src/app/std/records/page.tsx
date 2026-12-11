import { rolePage } from "@/src/components/role-page";
import Records from "@/src/components/student/records";
import { PageSkeleton, ListSkeleton } from "@/src/components/skeleton";

export default rolePage("student", Records, <PageSkeleton><ListSkeleton /></PageSkeleton>)