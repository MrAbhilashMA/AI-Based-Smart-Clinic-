import { useState } from 'react';
import { Doctor } from '../../types/clinic';

interface DoctorAvatarProps {
  doctor: Doctor;
  size?: 'sm' | 'md' | 'lg';
}

export function DoctorAvatar({ doctor, size = 'md' }: DoctorAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const dims =
    size === 'sm'
      ? 'w-8 h-8 text-xs'
      : size === 'lg'
      ? 'w-14 h-14 text-base'
      : 'w-10 h-10 text-sm';

  if (doctor.avatarUrl && !imgFailed) {
    return (
      <img
        src={doctor.avatarUrl}
        alt={doctor.name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${dims} rounded-lg object-cover object-top shrink-0 border border-[#E2E8F0] bg-slate-100`}
      />
    );
  }

  return (
    <div
      className={`${dims} rounded-lg shrink-0 flex items-center justify-center font-semibold text-white tracking-tight`}
      style={{ backgroundColor: doctor.accentColor }}
      aria-label={doctor.name}
    >
      {doctor.initials}
    </div>
  );
}
