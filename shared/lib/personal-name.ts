type NameParts = { first_name?: string; last_name?: string; name?: string };

export function fullName(person?: NameParts | null) {
  const name = [person?.first_name, person?.last_name].filter(Boolean).join(" ");
  return name.trim().replace(/\s+/g, " ") || (person?.name ?? "").trim().replace(/\s+/g, " ");
}
