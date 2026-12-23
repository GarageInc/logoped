import { useEffect, useState } from 'react';
import { fetchVerifiedStaff } from './backend';
import { staffRoleLabel, type StaffMember } from './staff';
import { VerifiedBadge } from './VerifiedBadge';

export function StaffList() {
  const [staff, setStaff] = useState<StaffMember[]>([]);

  useEffect(() => {
    let alive = true;
    void fetchVerifiedStaff().then((rows) => {
      if (alive && rows) setStaff(rows);
    });
    return () => {
      alive = false;
    };
  }, []);

  if (staff.length === 0) {
    return <p>Проверенные логопеды и сотрудники появятся здесь после проверки.</p>;
  }

  return (
    <ul className="staff-list">
      {staff.map((person) => (
        <li key={person.id}>
          <strong>{person.name}</strong>
          <VerifiedBadge checked={person.verified} feminine={person.role !== 'therapist'} />
          <span>
            {staffRoleLabel(person.role)}
            {person.city ? `, ${person.city}` : ''}
          </span>
          {person.about && <p>{person.about}</p>}
        </li>
      ))}
    </ul>
  );
}
