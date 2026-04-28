import { User } from 'lucide-react';
import { useState } from 'react';
import { cn } from '../lib/utils';

interface UserAvatarProps {
  photoURL?: string;
  name?: string;
  className?: string;
  iconClassName?: string;
}

export default function UserAvatar({ photoURL, name, className, iconClassName }: UserAvatarProps) {
  const [error, setError] = useState(false);
  const initials = name ? name[0].toUpperCase() : 'U';

  return (
    <div className={cn(
      "rounded-xl bg-blue-50 flex items-center justify-center text-blue-600 overflow-hidden shrink-0",
      className
    )}>
      {photoURL && !error ? (
        <img 
          src={photoURL} 
          alt={name || ""} 
          className="w-full h-full object-cover"
          onError={() => setError(true)}
          referrerPolicy="no-referrer"
        />
      ) : (
        <span className={cn("font-bold", iconClassName)}>
          {name ? initials : <User className="w-1/2 h-1/2" />}
        </span>
      )}
    </div>
  );
}
