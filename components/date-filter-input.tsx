"use client";

import DateInput from "@/components/shared/date-input";

type Props = {
  id: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  className: string;
};

export default function DateFilterInput(props: Props) {
  return <DateInput {...props} />;
}
