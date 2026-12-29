export type NameParts = { first_name?: string; last_name?: string; name?: string };

export const personalNameLabel = "نام و نام خانوادگی";
export const personalNameMaxLength = 301;

const normalize = (value = "") => value.trim().replace(/\s+/g, " ");

export function fullName(person?: NameParts | null) {
  return normalize([person?.first_name, person?.last_name].filter(Boolean).join(" ")) || normalize(person?.name);
}

export function withNameParts({ full_name, ...data }: Record<string, string>, person?: NameParts) {
  const name = normalize(full_name);
  const previousFirst = normalize(person?.first_name);
  const previousLast = normalize(person?.last_name);
  if (previousFirst && previousLast && name === fullName(person)) {
    return { ...data, first_name: person?.first_name, last_name: person?.last_name };
  }

  let boundary = name.indexOf(" ");
  if (previousFirst && name.startsWith(previousFirst + " ")) {
    boundary = previousFirst.length;
  } else if (previousLast && name.endsWith(" " + previousLast)) {
    boundary = name.length - previousLast.length - 1;
  }
  const first = name.slice(0, boundary);
  const last = name.slice(boundary + 1);
  if (boundary < 1 || !last) throw new Error("نام و نام خانوادگی را کامل وارد کنید.");
  if (first.length > 150 || last.length > 150) {
    throw new Error("نام و نام خانوادگی هر کدام باید حداکثر ۱۵۰ نویسه باشند.");
  }
  return { ...data, first_name: first, last_name: last };
}
