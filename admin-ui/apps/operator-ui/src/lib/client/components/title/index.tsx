// SPDX-FileCopyrightText: 2025 Contributors to the CitrineOS Project
//
// SPDX-License-Identifier: Apache-2.0

import config from '@lib/utils/config';
import { motion } from 'motion/react';
import { useTheme } from 'next-themes';
import Image from 'next/image';
import React from 'react';

export interface LogoProps {
  collapsed?: boolean;
  /** White-label brand (another App selected in the sidebar). Without it the default ChargeMAX logo is shown. */
  brand?: { name: string; logo?: string } | null;
}

/** Logo of a white-label brand: its uploaded image, or its name as a wordmark in the brand colour. */
const BrandLogo: React.FC<{ collapsed: boolean; brand: { name: string; logo?: string } }> = ({
  collapsed,
  brand,
}) => (
  <div className="flex h-[84px] w-full items-center justify-center">
    {brand.logo ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={brand.logo}
        alt={brand.name}
        className={
          collapsed ? 'max-h-10 max-w-12 object-contain' : 'max-h-11 max-w-[80%] object-contain'
        }
      />
    ) : collapsed ? (
      <span className="flex size-10 items-center justify-center rounded-lg bg-primary text-lg font-bold text-primary-foreground">
        {brand.name.slice(0, 1).toUpperCase()}
      </span>
    ) : (
      <span className="truncate text-2xl font-bold tracking-tight text-primary">{brand.name}</span>
    )}
  </div>
);

const LOGO_URL = config.logoUrl;

export const Logo: React.FC<LogoProps> = (props: LogoProps) => {
  const { collapsed = false, brand } = props;
  const { theme } = useTheme();

  if (brand) return <BrandLogo collapsed={collapsed} brand={brand} />;

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: 84,
        display: 'flex',
        alignItems: 'center',
      }}
    >
      <motion.img
        src={LOGO_URL}
        alt="Collapsed Logo"
        initial={{ scale: 0.2, opacity: 0, x: -10, left: 0 }}
        animate={{
          scale: collapsed ? 0.5 : 0.2,
          opacity: collapsed ? 1 : 0,
          x: collapsed ? '-50%' : -10,
          left: collapsed ? '50%' : 0,
        }}
        style={{
          position: 'absolute',
          height: 64,
        }}
      />
      {!collapsed && (
        <div
          style={{
            position: 'relative',
            width: '80%',
            height: 44,
            margin: '0 auto',
          }}
        >
          <Image
            src={theme === 'light' ? '/logo-black.svg' : '/logo-white.svg'}
            alt={`${config.appName} Logo`}
            fill
            style={{
              objectFit: 'contain',
            }}
          />
        </div>
      )}
    </div>
  );
};
