import { rolePage } from "@/src/components/role-page";
import Setting from "@/src/components/admin/setting";
import { PageSkeleton, CardSkeleton } from "@/src/components/skeleton";

export default rolePage("admin", Setting, (
  <PageSkeleton>
    <div className="grid gap-6">
      <CardSkeleton lines={2} />
      <CardSkeleton lines={1} />
    </div>
  </PageSkeleton>
))
