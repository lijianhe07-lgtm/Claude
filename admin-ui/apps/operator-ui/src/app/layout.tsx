// SPDX-FileCopyrightText: 2025 Contributors to the CitrineOS Project
//
// SPDX-License-Identifier: Apache-2.0

import { Providers } from '@lib/providers';
import config from '@lib/utils/config';
import { type Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages } from 'next-intl/server';
import { cookies } from 'next/headers';
import React from 'react';
import './globals.css';
import { NuqsAdapter } from 'nuqs/adapters/next/app';

export const metadata: Metadata = {
  title: config.appName,
  icons: {
    icon: '/favicon.svg',
  },
};

const fallbackLocale = 'en';

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const theme = cookieStore.get('theme');
  const mode = theme?.value === 'dark' ? 'dark' : 'light';

  const locale = await getLocale();
  const messages = await getMessages();
  const fallbackMessages = await getMessages({ locale: fallbackLocale });

  return (
    <html lang={locale} suppressHydrationWarning>
      <body>
        <NextIntlClientProvider locale={locale} messages={{ ...fallbackMessages, ...messages }}>
          <NuqsAdapter>
            <Providers defaultMode={mode}>{children}</Providers>
          </NuqsAdapter>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
