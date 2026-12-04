'use client'
import { useState, useContext, useEffect, useRef } from 'react'
import Header from '@/components/Header';

import { AppShell, Box, Button, Center, Flex, Group, Indicator, Menu, NavLink, NumberInput, Stack, Text, Textarea, Modal, TextInput, Select, Progress } from '@mantine/core';
import { useForm } from '@mantine/form';

import { authClient } from "@/lib/auth-client"
import PickerButton from "@/components/PickerButton"
import StatusFooter from '@/components/StatusFooter';
import { requestJson } from '@/lib/request';
import { useOperation } from '@/lib/useOperation';

// import SpotifySync from '@/components/SpotifySync';
import { TabsContext } from 'components/Context.js'

import { update } from 'lodash';

export default function Home({
}) {
	const [profile, setProfile] = useState();
	const [showPicker, setShowPicker] = useState();
    const [syncStatus, setSyncStatus] = useState({ current: 0, total: 0, label: '' });
	// Progress and errors for saves, shown in the footer
	const op = useOperation();

	let {
		userTabs,
		userProjects, 
	} = useContext(TabsContext)

	useEffect(() => {
		async function fetchProfile() {
			// The server creates an empty profile on first visit
			await op.run({ label: 'Loading profile...', failure: 'Could not load profile' }, async () => {
				setProfile(await requestJson(`/api/profile`))
			})
		}
		fetchProfile();
	}, []);

	useEffect(() => {
		if (profile) {
			form.setValues({
				_id: profile['_id'] ?? "",
				libraryFolder: profile['libraryFolder'] ?? "",
				projectsFolder: profile['projectsFolder'] ?? "",
				spotifyPlaylistId: profile['spotifyPlaylistId'] ?? "",
			});
		}
	}, [profile]);

	useEffect( () => {
		console.log('show picker:', showPicker)
	}, [showPicker])

	// Saves the profile and shows the saved version; failures show in the footer
	async function saveProfile(saveObj) {
		await op.run({ label: 'Saving profile...', failure: 'Save failed' }, async () => {
			const savedRecord = await requestJson(`/api/profile`, {
				method: 'PUT',
				body: JSON.stringify({ profile: saveObj })
			})
			setProfile(savedRecord)
		})
	}

	// folderKey is captured when the picker opens, since showPicker is cleared right after picking
	async function updatePickedFolder(newFolder, folderKey) {
		const newFolderId = newFolder?.docs?.[0]?.id
		if (!newFolderId) return

		// Only update the page once the save succeeds, so it never shows an unsaved folder
		await saveProfile({ ...profile, [folderKey]: newFolderId })
	}

	const form = useForm({
		initialValues: {
			_id: "",
			libraryFolder: "",
			projectsFolder: "",
			spotifyPlaylistId: "",
		}
	});

	return (
		<AppShell
			h="100dvh"
			header={{ height: 50 }}
			footer={{ height: 25 }}
		>
			<AppShell.Header>
				<Header />

			</AppShell.Header>

			<AppShell.Navbar >

			</AppShell.Navbar>

			<AppShell.Main h="100%">
				<Group h="100%" justify='center' >
					<Stack w="50%" justify="center" >
						<form onSubmit={form.onSubmit((values) => { saveProfile(values); })}>
							<Group align='flex-end' justify="space-between" wrap="nowrap">
								<TextInput
									// w="100%"
									label="Library Folder"
									disabled
									key={form.key('libraryFolder')}
									{...form.getInputProps('libraryFolder')}
								/>
								<Button w={300} onClick={ () => setShowPicker('library') }>Update Library Folder</Button>
							</Group>
							<Group align='flex-end' justify="space-between" wrap="nowrap">
								<TextInput
									// w="100%"
									label="Projects Folder"
									disabled
									key={form.key('projectsFolder')}
									{...form.getInputProps('projectsFolder')}
								/>
								<Button w={300} onClick={ () => setShowPicker('projects') }>Update Projects Folder</Button>
							</Group>
							<Group align='flex-end' justify="flex-end" wrap="nowrap">
								<Button w={300} color="#1ED761" onClick={async () => {
									authClient.linkSocial({
										provider: "spotify",
										callbackURL: "/profile"
									})
								}}>Sign in with Spotify</Button>

							</Group>
						</form>
					</Stack>
				</Group>
			</AppShell.Main>
			<AppShell.Footer>
				<StatusFooter label={op.label} error={op.error} syncStatus={syncStatus} />
			</AppShell.Footer>
			{showPicker && <PickerButton
				key="picker"
				title={`Choose ${showPicker} folder`}
				onPicked={(e) => { updatePickedFolder(e.detail, `${showPicker}Folder`); setShowPicker(); } }
				onCanceled={() => { console.log("Picker was canceled"); setShowPicker(); } }
			/>}
		</AppShell>

	);
}
