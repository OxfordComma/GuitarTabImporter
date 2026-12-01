// Server-only helper for getting a linked provider's OAuth access token.
import { auth } from "@/lib/auth";
import { headers } from "next/headers";

/**
 * Returns { accessToken, ... } for the signed-in user's linked account with this provider
 * ("google", "spotify"). Better Auth refreshes the token if it has expired.
 *
 * Better Auth 1.7 no longer accepts `providerId` in getAccessToken; it needs the internal
 * account row id, so look the account up first.
 */
export async function getProviderAccessToken(providerId) {
    const requestHeaders = await headers();
    const accounts = await auth.api.listUserAccounts({ headers: requestHeaders });
    const account = accounts.find(a => a.providerId === providerId);
    if (!account) {
        const error = new Error(`No ${providerId} account is linked. Connect it from your profile.`);
        error.status = 403;
        throw error;
    }
    // `id` is Better Auth's account id; `accountId` is the provider's own user id
    return auth.api.getAccessToken({
        body: { accountId: account.id },
        headers: requestHeaders,
    });
}
