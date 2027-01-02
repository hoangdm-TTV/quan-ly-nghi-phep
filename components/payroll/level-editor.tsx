import type { ComponentProps } from "react";
import PayrollForm from "./payroll-form";
import VersionList from "./version-list";

type Props = ComponentProps<typeof PayrollForm> & Pick<ComponentProps<typeof VersionList>, "versions" | "current">;

/** Form nhập một mức (chung, chức vụ, riêng hoặc hệ số) kèm các bản đã lưu của mức đó. */
export default function LevelEditor({ versions, current, ...form }: Props) {
  return (
    <>
      <PayrollForm {...form} />
      <VersionList kind={form.kind} id={form.id} position={form.position} versions={versions} current={current} />
    </>
  );
}
