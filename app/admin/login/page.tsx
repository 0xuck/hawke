import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

export const dynamic = 'force-dynamic';

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <main className="min-h-screen flex items-center justify-center px-4 bg-background">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Hawke admin</CardTitle>
        </CardHeader>
        <CardContent>
          <form action="/api/admin/login" method="POST" className="flex flex-col gap-3">
            <Input
              type="password"
              name="password"
              placeholder="Password"
              autoComplete="current-password"
              required
              autoFocus
            />
            {error === 'invalid' && (
              <p className="text-sm text-destructive">Invalid password.</p>
            )}
            <Button type="submit">Sign in</Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
