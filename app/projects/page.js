'use client'
import { TabsContext } from 'components/Context.js'
import { useState, useEffect, useContext, useRef } from 'react'
import Header from '@/components/Header';
import { AppShell, Button, Group, Menu, NavLink, Stack, Text, Modal, TextInput, Select, Burger } from '@mantine/core';
import { useDisclosure, useMediaQuery } from '@mantine/hooks';
import { useForm } from '@mantine/form';
import Editor from '@/components/Editor';
import StatusFooter from '@/components/StatusFooter';
import { updateSpotifyPlaylist } from '@/lib/spotify';
import { requestJson } from '@/lib/request';
import { useOperation } from '@/lib/useOperation';


function OpenModal({ opened, close, projects, submit }) {
	const form = useForm({
		initialValues: {}
	});
	const [projectId, setProjectId] = useState();


	return (
		<Modal opened={opened} onClose={close} title="Open Project" centered>
			<form onSubmit={form.onSubmit(() => { submit(projectId); form.reset(); close() })}>
				<Stack>
					<Select
						data={projects.map(p => ({
							value: p._id,
							label: `${p?.name}`
						}))}
						value={projectId}
						onChange={(value) => setProjectId(value)}
						placeholder="Choose a project"
						searchable
					/>
					<Group justify="flex-end" mt="md">
						<Button type='submit'>Open</Button>
					</Group>
				</Stack>
			</form>
		</Modal>
	)
}

function EditModal({ opened, close, object: project, submit, isNew }) {
	const form = useForm({
		initialValues: {
			_id: null,
			folder: null,
			name: "",
			tabIds: [],
			collaborators: [],
			spotifyPlaylistId: null,
		}
	});

	// Load the form each time the modal opens: blank for a new project, otherwise the current one
	useEffect(() => {
		if (!opened) return;
		if (isNew || !project) {
			form.reset();
		}
		else {
			form.setValues({ ...project });
		}
	}, [opened]);

	return (
		<Modal opened={opened} onClose={close} title="Edit Project" centered>
			<form onSubmit={form.onSubmit((values) => { submit(values); close() })}>
				<Stack>
					<TextInput label="Project Name" key={form.key('name')} {...form.getInputProps('name')} />
					<Group justify="flex-end" mt="md">
						<Button type='submit'>Save</Button>
					</Group>
				</Stack>
			</form>
		</Modal>
	)
}

function DeleteModal({ opened, close, object: project, submit }) {
	return (
		<Modal opened={opened} onClose={close} title="Delete Project" centered>
			Are you sure you would like to delete the project {`${project?.name}`}?
			<Group justify="flex-end" mt="md">
				<Button color='red' onClick={() => submit(project)}>Delete</Button>
			</Group>
		</Modal>
	)
}

function PickTabModal({ opened, close, tabs, submit, mode }) {
	const [tabId, setTabId] = useState();
	const isRemove = mode === 'remove';

	return (
		<Modal opened={opened} onClose={close} title={isRemove ? 'Remove Tab from Project' : 'Add Tab to Project'} centered>
			<form onSubmit={(event) => {
				event.preventDefault();
				if (tabId) {
					submit(tabId); setTabId(undefined); close();
				}
			}}>
				<Stack>
					<Select
						data={tabs.map(t => ({
							value: t._id,
							label: `${t?.songName} - ${t?.artistName}`
						}))}
						value={tabId}
						onChange={(value) => setTabId(value)}
						placeholder="Choose a tab"
						searchable
					/>
					<Group justify="flex-end" mt="md">
						<Button type='submit' color={isRemove ? 'red' : undefined}>{isRemove ? 'Remove' : 'Add'}</Button>
					</Group>
				</Stack>
			</form>
		</Modal>
	)
}

// The last opened project, per browser. Storage can be unavailable (e.g. private mode), so never throw.
const LAST_PROJECT_KEY = 'tabr:lastProjectId'
function readLastProjectId() {
	try { return localStorage.getItem(LAST_PROJECT_KEY) } catch { return null }
}
function writeLastProjectId(id) {
	try {
		if (id) localStorage.setItem(LAST_PROJECT_KEY, id)
		else localStorage.removeItem(LAST_PROJECT_KEY)
	} catch { }
}

// Drive cleanup after the database change has succeeded: a file that is already gone is fine
async function deleteDriveItem(url, body, failureMessage) {
	try {
		await requestJson(url, { method: 'DELETE', body: JSON.stringify(body) })
	}
	catch (e) {
		if (e.status !== 404) throw new Error(`${failureMessage} (${e.message})`)
	}
}

export default function Projects({ }) {
	let {
		userTabs,
		userProjects, setUserProjects,
	} = useContext(TabsContext)

	const [activeProject, setActiveProject] = useState();
	const [activeTab, setActiveTab] = useState();
	const [isNew, setIsNew] = useState(false);
	const [pickTabMode, setPickTabMode] = useState();
	const [syncStatus, setSyncStatus] = useState({ current: 0, total: 0, label: '' });
	// Progress and errors for project operations, shown in the footer
	const op = useOperation();

	const [openModalOpened, openModalHandlers] = useDisclosure();
	const [editModalOpened, editModalHandlers] = useDisclosure();
	const [deleteModalOpened, deleteModalHandlers] = useDisclosure();
	const [pickTabModalOpened, pickTabModalHandlers] = useDisclosure();
	const [sidebarOpened, sidebarHandlers] = useDisclosure(true);
	const isPhone = useMediaQuery('(max-width: 36em)');

	// Reopen the last project this browser had open, once projects and tabs have both loaded
	// (otherwise its tabs briefly show as deleted)
	const restoredRef = useRef(false);
	useEffect(() => {
		if (restoredRef.current || activeProject || !userProjects?.length || !userTabs?.length) return;
		restoredRef.current = true;
		const lastId = readLastProjectId();
		const last = lastId && userProjects.find(p => p['_id'] === lastId);
		if (last) setActiveProject(last);
	}, [userProjects, userTabs]);

	// Remember the open project for next time
	useEffect(() => {
		if (activeProject?.['_id']) writeLastProjectId(activeProject['_id']);
	}, [activeProject?.['_id']]);

	function newMenu() {
		setIsNew(true)
		editModalHandlers.open()
	}

	function openMenu() {
		openModalHandlers.open()
	}

	function editMenu() {
		setIsNew(false)
		editModalHandlers.open()
	}

	function saveMenu() {
		saveProject(activeProject)
	}

	function deleteMenu() {
		deleteModalHandlers.open()
	}

	// Saves a project record (no Drive changes) and updates local state. Throws on failure.
	async function persistProject(project) {
		await requestJson(`api/project?id=${project['_id']}`, {
			method: 'PUT',
			body: JSON.stringify({ record: project })
		})
		setUserProjects(prev => prev.map(p => p['_id'] === project['_id'] ? project : p))
		setActiveProject(project)
	}

	async function updateSpotifyPlaylistMenu() {
		const project = activeProject
		const userTabsMap = new Map(userTabs.map(t => [t['_id'], t]))

		await updateSpotifyPlaylist({
			name: project['name'],
			tabs: project['tabIds'].map(t => userTabsMap.get(t['tabId'])),
			playlistId: project['spotifyPlaylistId'],
			// Remember the new playlist on the project
			onPlaylistCreated: (spotifyPlaylistId) => persistProject({ ...project, spotifyPlaylistId }),
			setStatus: setSyncStatus,
		})
	}

	async function saveProject(saveObj) {
		// Decide from the data itself, not the isNew UI flag, so a stale flag can't create a duplicate
		const isNewProject = !saveObj['_id']

		if (isNewProject) {
			await op.run({ label: 'Creating project...', failure: 'Create project failed' }, async () => {
				const { _id, ...fields } = saveObj

				// Create the project's Drive folder first, since the record stores its id
				const folder = await requestJson(`api/folder`, {
					method: 'POST',
					body: JSON.stringify({ name: fields['name'] })
				})
				const folderId = folder?.data?.id
				if (!folderId) throw new Error('Google Drive did not return a folder id.')

				let savedProject
				try {
					savedProject = await requestJson(`api/project`, {
						method: 'POST',
						body: JSON.stringify({ record: { ...fields, folder: folderId } })
					})
				}
				catch (e) {
					// Don't leave an empty Drive folder behind
					await requestJson(`api/folder`, { method: 'DELETE', body: JSON.stringify({ id: folderId }) }).catch(() => {})
					throw e
				}

				const newProject = { ...fields, folder: folderId, '_id': savedProject['insertedId'] }
				setUserProjects(prev => [newProject, ...prev])
				setActiveProject(newProject)
				setActiveTab()
				setIsNew(false)
				sidebarHandlers.open()
			})
		}
		else {
			await op.run({ label: 'Saving project...', failure: 'Save failed' }, async () => {
				const previous = userProjects.find(p => p['_id'] === saveObj['_id'])
				const project = { ...previous, ...saveObj }

				// Only rename the Drive folder when the name actually changed
				if (project['folder'] && previous?.['name'] !== project['name']) {
					await requestJson(`api/folder`, {
						method: 'PUT',
						body: JSON.stringify({ id: project['folder'], name: project['name'] })
					})
				}

				await persistProject(project)
			})
		}
	}

	async function deleteProject(deleteObj) {
		deleteModalHandlers.close();

		await op.run({ label: 'Deleting project...', failure: 'Delete failed' }, async () => {
			await requestJson(`api/project?id=${deleteObj['_id']}`, { method: 'DELETE' })

			// The record is gone now, so update the page even if the folder cleanup below fails
			setUserProjects(prev => prev.filter(p => p['_id'] !== deleteObj['_id']))
			setActiveProject();
			writeLastProjectId(null);
			setActiveTab();

			if (deleteObj['folder']) {
				await deleteDriveItem(`api/folder`, { id: deleteObj['folder'] },
					'the project was deleted, but its Drive folder could not be removed')
			}
		})
	}

	async function addTabToProject(project, tabId) {
		await op.run({ label: 'Adding tab...', failure: 'Add tab failed' }, async () => {
			const tab = userTabs.find(t => t['_id'] === tabId)
			if (!tab) throw new Error('that tab no longer exists.')
			if (!project['folder']) throw new Error('this project has no Drive folder.')

			// Create the shortcut in the project folder
			const shortcut = await requestJson(`api/shortcut`, {
				method: 'PUT',
				body: JSON.stringify({ tab: tab, folder: project['folder'] })
			})
			const shortcutId = shortcut?.data?.id
			if (!shortcutId) throw new Error('Google Drive did not return a shortcut id.')

			try {
				await persistProject({
					...project,
					tabIds: [...project['tabIds'], { tabId, shortcutId }],
				})
			}
			catch (e) {
				// Don't leave a shortcut for a tab the project doesn't list
				await requestJson(`api/shortcut`, { method: 'DELETE', body: JSON.stringify({ record: { id: shortcutId } }) }).catch(() => {})
				throw e
			}
		})
	}

	async function removeTabFromProject(project, tabId) {
		await op.run({ label: 'Removing tab...', failure: 'Remove tab failed' }, async () => {
			const entry = project['tabIds'].find(t => t['tabId'] === tabId)

			// Update the project first so the list is right even if the shortcut cleanup fails
			await persistProject({
				...project,
				tabIds: project['tabIds'].filter(t => t['tabId'] !== tabId),
			})
			if (activeTab?.['_id'] === tabId) setActiveTab()

			if (entry?.['shortcutId']) {
				await deleteDriveItem(`api/shortcut`, { record: { id: entry['shortcutId'] } },
					'the tab was removed, but its Drive shortcut could not be deleted')
			}
		})
	}

	const projectTabIds = activeProject?.['tabIds']?.map(t => t['tabId']) ?? []

	return (
		<AppShell
			h="100dvh"
			style={{ overflow: 'hidden' }}
			header={{ height: 50 }}
			navbar={{
				width: 300,
				breakpoint: 'xs',
				collapsed: { mobile: !sidebarOpened, desktop: !sidebarOpened },
			}}
			footer={{
				height: 25
			}}
		>
			<AppShell.Header>
				<Group h="100%" >
					<Burger ml={5} opened={sidebarOpened} onClick={() => sidebarHandlers.toggle() } />
					<Header />
				</Group>
			</AppShell.Header>

			<AppShell.Navbar >
				<AppShell.Section>
					<Group gap={5} justify='flex-start' wrap='nowrap'>
						<Menu position='bottom-start' shadow="md" color="#4B0082">
							<Menu.Target>
								<Button size='xs'>file</Button>
							</Menu.Target>

							<Menu.Dropdown>
								<Menu.Item
									onClick={() => newMenu()}
								>
									New
								</Menu.Item>
								<Menu.Item
									onClick={() => openMenu()}
								>
									Open
								</Menu.Item>
								<Menu.Item
									onClick={() => editMenu()}
									disabled={!activeProject}
								>
									Edit
								</Menu.Item>
								<Menu.Item
									onClick={() => saveMenu()}
									disabled={activeProject === undefined}
								>
									Save
								</Menu.Item>
								<Menu.Item
									color="red"
									onClick={() => deleteMenu()}
									disabled={activeProject === undefined}
								>
									Delete
								</Menu.Item>
							</Menu.Dropdown>
						</Menu>

						<Menu position='bottom-start' shadow="md" color="#4B0082">
							<Menu.Target>
								<Button size='xs'>tabs</Button>
							</Menu.Target>
							<Menu.Dropdown>
								<Menu.Item
									onClick={() => { setPickTabMode('add'); pickTabModalHandlers.open() }}
									disabled={activeProject === undefined}
								>
									Add
								</Menu.Item>
								<Menu.Item
									onClick={() => { setPickTabMode('remove'); pickTabModalHandlers.open() }}
									disabled={activeProject === undefined}
								>
									Remove
								</Menu.Item>

							</Menu.Dropdown>
						</Menu>

						<Menu position='bottom-start' shadow="md" color="#4B0082">
							<Menu.Target>
								<Button size='xs'>social</Button>
							</Menu.Target>
							<Menu.Dropdown>
								<Menu.Item
									onClick={() => updateSpotifyPlaylistMenu()}
									disabled={activeProject === undefined}
								>
									{`${(activeProject?.spotifyPlaylistId ? 'Update' : 'Create')} Spotify playlist`}
								</Menu.Item>
								<Menu.Item
									onClick={() => activeProject?.['folder'] && window.open(`https://drive.google.com/drive/u/0/folders/${activeProject['folder']}`)}
									disabled={!activeProject?.['folder']}
								>
									Open Drive folder
								</Menu.Item>
							</Menu.Dropdown>
						</Menu>

					</Group>
				</AppShell.Section>

				<AppShell.Section h="100%" style={{ overflowY: 'scroll' }}>
					{activeProject?.['tabIds']?.map(({ tabId }) => {
						const tab = userTabs.find(t => t._id === tabId)

						// The tab was deleted from the library but is still listed in this project
						if (!tab) {
							return (
								<NavLink
									key={tabId}
									label={
										<Stack gap={0}>
											<Text fz="14" c="dimmed">Deleted tab</Text>
											<Text fz="12" c="dimmed">Click to remove from project</Text>
										</Stack>
									}
									onClick={() => removeTabFromProject(activeProject, tabId)}
								/>
							)
						}

						return (
							<NavLink
								key={tab['_id']}
								label={
									<Stack gap={0}>
										<Text fz="14">{tab['songName']}</Text>
										<Text fz="12">{tab['artistName']}</Text>
									</Stack>
								}
								onClick={() => {
									setActiveTab(tab);
									// On phones the list covers the editor, so get out of the way
									if (isPhone) sidebarHandlers.close();
								}}
								active={activeTab && tab['_id'] === activeTab['_id']}
							/>
						)
					})}
				</AppShell.Section>
			</AppShell.Navbar>

			<AppShell.Main h="100%" >
				<AppShell.Section>
					<Group gap="xs" px={15} py={4} wrap="nowrap" style={{ borderBottom: '1px solid var(--app-shell-border-color)' }} h="auto">
						<Stack flex={1} gap={0} align="center" miw={0}>
							<Text fw="bold" truncate="end" maw="100%">
								{activeProject && `${activeProject?.['name'].replaceAll(/[ ',./]/g, '').toLowerCase()}.proj`}
							</Text>
							{/* With the sidebar closed on phones, this is the only place the song shows */}
							{activeTab && (
								<Text size="sm" c="dimmed" truncate="end" maw="100%">
									{activeTab['songName']} – {activeTab['artistName']}
								</Text>
							)}
						</Stack>
						{activeTab && (activeTab['capo'] > 0 || activeTab['tuning']) && (
							<Stack gap={0} align="flex-end">
								{activeTab['capo'] > 0 && <Text size="sm">capo {activeTab['capo']}</Text>}
								{activeTab['tuning'] && <Text size="sm">{activeTab['tuning']}</Text>}
							</Stack>
						)}
					</Group>
				</AppShell.Section>

				<AppShell.Section h="100%" grow style={{ overflow: 'none' }}>
					<Editor
						key={activeTab?.['_id']}
						initialText={activeTab?.tabText ?? ""}
						fontSize={activeTab?.['fontSize']}
						disabled={true}
					/>
				</AppShell.Section>

				<OpenModal
					opened={openModalOpened}
					close={openModalHandlers.close}
					projects={userProjects}
					submit={(_id) => {
						setActiveProject(userProjects.find(p => p['_id'] === _id))
						setActiveTab()
						// Show the project's tab list (it may have been closed on a phone)
						sidebarHandlers.open()
					}}
				/>
				<EditModal
					opened={editModalOpened}
					close={() => { editModalHandlers.close(); setIsNew(false); }}
					object={activeProject}
					submit={saveProject}
					isNew={isNew}
				/>
				<DeleteModal
					opened={deleteModalOpened}
					close={deleteModalHandlers.close}
					object={activeProject}
					submit={deleteProject}
				/>
				<PickTabModal
					opened={pickTabModalOpened}
					close={pickTabModalHandlers.close}
					mode={pickTabMode}
					tabs={pickTabMode === 'add' ?
						userTabs.filter(t => !projectTabIds.includes(t['_id'])) :
						pickTabMode === 'remove' ?
							userTabs.filter(t => projectTabIds.includes(t['_id'])) :
							[]
					}
					submit={(_id) => pickTabMode === 'add' ?
						addTabToProject(activeProject, _id) :
						pickTabMode === 'remove' ?
							removeTabFromProject(activeProject, _id) :
							undefined
					}
				/>
			</AppShell.Main>

			<AppShell.Footer>
				<StatusFooter label={op.label} error={op.error} syncStatus={syncStatus} />
			</AppShell.Footer>
		</AppShell>
	)
}
