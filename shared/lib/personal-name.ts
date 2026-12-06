type NameParts = { first_name: string; last_name: string };

export function fullName(person: NameParts) {
  return [person.first_name, person.last_name].filter(Boolean).join(" ");
}

export function splitFullName(value: string, saved: NameParts): NameParts {
  const name = value.trim().replace(/\s+/g, " ");
  const [firstName, ...surname] = name.split(" ");
  if (!firstName || !surname.length) {
    throw new Error("نام و نام خانوادگی را کامل وارد کنید.");
  }
  if (
    saved.first_name &&
    saved.last_name &&
    name === fullName(saved).trim().replace(/\s+/g, " ")
  ) {
    return { first_name: saved.first_name, last_name: saved.last_name };
  }
  const lastName = surname.join(" ");
  if (firstName.length > 150 || lastName.length > 150) {
    throw new Error("نام یا نام خانوادگی طولانی‌تر از حد مجاز است.");
  }
  return { first_name: firstName, last_name: lastName };
}
