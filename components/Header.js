'use client'

import { Group, Anchor, Button, Modal, TextInput, Center, Stack, PasswordInput, Checkbox, Loader } from '@mantine/core'
import { authClient } from '@/lib/auth-client'
import { useDisclosure } from '@mantine/hooks'
import { useForm } from '@mantine/form'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

export default function Header ({ 
  headings = []
}) {
  const { data: session, isPending } = authClient.useSession();

  const router = useRouter()

  if (session) {
    headings = [
      { title: 'Library', href: '/library' },
      { title: 'Projects', href: '/projects' },
    ]
  }

  function signIn() {
    authClient.signIn.social({
      provider: "google",
      callbackURL: "/library"
    });
  }

  function signOut() {
    authClient.signOut({
      fetchOptions: { onSuccess: () => {
        router.push("/"); // redirect to login page
      }}
    });
  }

  
  return (
    <Group flex={1} h="100%" px={{ base: 'xs', sm: 'md' }} gap="sm" wrap="nowrap" miw={0}>
      <Anchor size='xl' c='white' fw={1000} href='/' component={Link}>TABR</Anchor>
      {
        headings.map(h => (
          <Anchor c='white' key={h['title']} href={h['href']} component={Link}>{h['title']}</Anchor>
        ))
      }
      <Group ml="auto" wrap="nowrap">
        {
          isPending ?
            <Loader /> :
          session ?
            <Group wrap="nowrap" gap="sm">
              {/* The email doesn't fit next to the nav links on phones */}
              <Anchor href="/profile" component={Link} visibleFrom="sm">{session['user']['email']}</Anchor>
              <Button onClick={signOut} size="compact-md">Sign Out</Button>
            </Group> :
            <Group> 
              <Button onClick={signIn}>Sign In</Button>
            </Group> 
          }
      </Group>

      {/* <Center>
        <Modal title={modalMethod} opened={signInOutModalOpened} onClose={close}>
          <form onSubmit={form.onSubmit((values) => onFormSubmit(values))}>
            <Stack>
              <Button type="submit">Sign in with Google</Button>
            </Stack>
          </form>
        </Modal>
      </Center> */}
    </Group>
  )
}
