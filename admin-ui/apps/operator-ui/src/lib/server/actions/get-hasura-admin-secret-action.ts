// SPDX-FileCopyrightText: 2025 Contributors to the CitrineOS Project
//
// SPDX-License-Identifier: Apache-2.0
'use server';

import { authedAction, type ActionResult } from '@lib/utils/action-guard';
import config from '@lib/utils/config';
import { mgHasFullAccess } from '@lib/server/mg-full-access';

export async function getHasuraAdminSecretAction(): Promise<ActionResult<string>> {
  return authedAction<string>(async (session) => {
    // Sub-accounts limited to their own App or batches must not be able to query Hasura directly.
    if (!(await mgHasFullAccess(session))) return '';
    return config.hasuraAdminSecret || '';
  });
}
