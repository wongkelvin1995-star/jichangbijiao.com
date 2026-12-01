import { VERIFICATION_LABEL } from "@/lib/format";
import type { VerificationStatus } from "@/lib/types";

const CLASS: Record<VerificationStatus, string> = {
  verified: "badge-success",
  pending: "badge-warning",
  unverified: "badge-neutral",
  outdated: "badge-danger",
};

export function StatusBadge({ status, label }: { status: VerificationStatus; label?: string }) {
  return (
    <span className={CLASS[status]} title={`数据核实状态：${VERIFICATION_LABEL[status]}`}>
      <span
        aria-hidden="true"
        className={`inline-block h-1.5 w-1.5 rounded-full ${
          status === "verified" ? "bg-success" : status === "pending" ? "bg-warning" : status === "outdated" ? "bg-danger" : "bg-muted"
        }`}
      />
      {label ?? VERIFICATION_LABEL[status]}
    </span>
  );
}

export function ExampleBadge() {
  return (
    <span className="badge-secondary" title="演示数据：所有数值均为占位值，仅用于本地检查">
      演示数据
    </span>
  );
}

export function SponsoredBadge() {
  return (
    <span className="badge-warning" title="该品牌为付费赞助位。赞助不影响评分与数据。">
      赞助
    </span>
  );
}

export function DraftBadge() {
  return <span className="badge-danger">草稿</span>;
}
