"use client";

type Props = {
  id: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  className: string;
};

export default function DateFilterInput({
  id,
  name,
  value,
  onChange,
  className,
}: Props) {
  return (
    <input
      id={id}
      name={name}
      type="date"
      lang="vi"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={className}
    />
  );
}
