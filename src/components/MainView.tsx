import { useState, memo } from 'react';
import {
  AppShell,
  NavLink,
  Title,
  Text,
  Group,
  Center,
  FileButton,
  Button,
  Stack,
  ScrollArea,
  Progress
} from '@mantine/core';
import {
  useWebSocketStore,
  sendMessage,
  sendBinary,
  handleDownloadFile
} from '../hooks/useWebsocket';

const MainView = () => {
  const [selectedUser, setSelectedUser] = useState<string | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [sendProgress, setSendProgress] = useState(0);

  const {
    allOnlineUsers,
    transferState,
    incomingFile,
    fileSender,
    progress,
    bytesReceived,
  } = useWebSocketStore();


  const CHUNK_SIZE = 1024 * 128;

  const handleSendFile = async () => {
    if (!file || !selectedUser) return;

    setIsSending(true);
    setSendProgress(0);

    const totalChunks = Math.ceil(file.size / CHUNK_SIZE);
    console.log(`Sending file: ${file.name}, size: ${file.size}, chunks: ${totalChunks}`);

    sendMessage({
      message: 'file-start',
      to: selectedUser,
      payload: {
        name: file.name,
        size: file.size,
        type: file.type,
        totalChunks: totalChunks
      }
    });

    await new Promise(resolve => setTimeout(resolve, 100));

    let startPointer = 0;
    let chunkNumber = 0;

    try {
      while (startPointer < file.size) {
        const endPointer = Math.min(startPointer + CHUNK_SIZE, file.size);
        const chunk = file.slice(startPointer, endPointer);

        await sendBinary(chunk);

        chunkNumber++;
        startPointer = endPointer;

        const currentProgress = Math.round((startPointer / file.size) * 100);
        setSendProgress(currentProgress);
      }

      await new Promise(resolve => setTimeout(resolve, 100));

      sendMessage({
        message: 'file-end',
        to: selectedUser
      });
    } catch (error) {
      console.error("File transfer failed:", error);
    } finally {
      setFile(null);
      setIsSending(false); // End sending state
    }
  };


  const renderMainContent = () => {
    if (isSending) {
      return (
        <Stack align="center" mt={100}>
          <Title order={2}>Sending file...</Title>
          <Text>{file?.name}</Text>
          <Progress value={sendProgress} w={300} size="lg" striped animated />
          <Text>{sendProgress}%</Text>
        </Stack>
      );
    }

    switch (transferState) {
      case 'receiving':
        return (
          <Stack align="center" mt={100}>
            <Title order={2}>Receiving file from {fileSender}...</Title>
            <Text>{incomingFile?.name}</Text>
            {/* `progress` now comes from the store */}
            <Progress value={progress} w={300} size="lg" striped animated />
            <Text>{progress}%</Text>
            <Text size="xs" c="dimmed">
              {/* `bytesReceived` and `incomingFile` come from the store */}
              {bytesReceived.toLocaleString()} / {incomingFile?.size.toLocaleString()} bytes
            </Text>
          </Stack>
        );
      case 'completed':
        return (
          <Stack align="center" mt={100}>
            <Title order={3}>File received successfully!</Title>
            <Text>{incomingFile?.name}</Text>
            <Text size="sm" c="dimmed">
              {bytesReceived.toLocaleString()} bytes
            </Text>
            {/* `handleDownloadFile` is imported from the store */}
            <Button onClick={handleDownloadFile} mt="lg">Download File</Button>
          </Stack>
        );
      case 'idle':
      default:
        return (
          <Stack align="center" mt={100}>
            <Title order={2}>Send a file to {selectedUser}</Title>
            <Text c="dimmed">Select a file to begin the transfer.</Text>
            <Group mt="lg">
              <FileButton onChange={setFile} accept="*/*">
                {(props) => <Button {...props}>Choose file</Button>}
              </FileButton>
              <Button disabled={!file || !selectedUser} onClick={handleSendFile}>
                Send
              </Button>
            </Group>
            {file && <Text size="sm" ta="center" mt="sm">Selected file: {file.name}</Text>}
          </Stack>
        );
    }
  };

  return (
    <AppShell padding="md" navbar={{ width: 300, breakpoint: 'sm' }}>
      <AppShell.Navbar p="xs">
        <AppShell.Section><Title order={3} p="sm">Online</Title></AppShell.Section>
        <AppShell.Section grow component={ScrollArea}>
          {/* `allOnlineUsers` now comes from the store */}
          {allOnlineUsers.map((user) => (
            <NavLink key={user} active={selectedUser === user} label={user} onClick={() => setSelectedUser(user)} />
          ))}
        </AppShell.Section>
      </AppShell.Navbar>

      <AppShell.Main>
        {selectedUser ? renderMainContent() : (
          <Center style={{ height: '100%' }}>
            <Text c="dimmed">Select a user from the left panel to send a file.</Text>
          </Center>
        )}
      </AppShell.Main>
    </AppShell>
  );
};

export default memo(MainView);
