import { TextInput, Button, Title, Paper, Container, Stack, Text } from '@mantine/core';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { memo, useEffect, useState, useRef } from 'react';
import { useWebSocketStore, sendMessage } from '../hooks/useWebsocket';

interface Login {
  onLoginSuccess: () => void;
}

const LoginView = ({ onLoginSuccess }: Login) => {
  const [isLoading, setIsLoading] = useState(false);

  const { status: connectionStatus, lastJsonMessage } = useWebSocketStore();

  const form = useForm({
    initialValues: { username: '' },
    validate: {
      username: (value) => (value.length < 3 ? 'Username must have at least 3 letters' : null),
    },
  });

  const lastProcessedMessageRef = useRef<any>(null);

  useEffect(() => {
    if (lastJsonMessage && lastJsonMessage !== lastProcessedMessageRef.current) {
      lastProcessedMessageRef.current = lastJsonMessage;
      setIsLoading(false);

      if (lastJsonMessage.type === 'connectionError' && lastJsonMessage.error === 'username already taken') {
        notifications.show({
          title: 'Registration Failed',
          message: 'This username is already taken. Please try another one.',
          color: 'red',
        });
        form.setFieldError('username', 'This username is already taken');
      }

      if (lastJsonMessage.type === "connectionSuccess") {
        notifications.show({
          title: 'Success!',
          message: 'You have been registered.',
          color: 'green',
        });
        setTimeout(() => {
          onLoginSuccess();
        }, 500);
      }
    }
  }, [lastJsonMessage, onLoginSuccess, form]);

  const handleRegister = (values: { username: string }) => {
    form.clearErrors();
    setIsLoading(true);

    sendMessage({
      type: 'connectionRequest',
      username: values.username,
    });
  };

  const isConnecting = connectionStatus !== 'open';

  return (
    <Container size={420} my={40}>
      <Title ta="center">File Transfer</Title>
      <Paper withBorder shadow="md" p={30} mt={30} radius="md">
        <form onSubmit={form.onSubmit(handleRegister)}>
          <Stack>
            {isConnecting && (
              <Text c="dimmed" ta="center" size="sm">
                {connectionStatus === 'connecting' ? 'Connecting to server...' : 'Connection lost. Please refresh.'}
              </Text>
            )}
            <TextInput
              required
              label="Username"
              placeholder="Your username"
              disabled={isConnecting || isLoading}
              {...form.getInputProps('username')}
              onChange={(event) => {
                form.setFieldValue('username', event.currentTarget.value);
                form.clearFieldError('username');
              }}
            />
            <Button
              type="submit"
              fullWidth
              mt="xl"
              loading={isLoading}
              disabled={isConnecting}
            >
              {isConnecting ? 'Waiting for connection...' : 'Register'}
            </Button>
          </Stack>
        </form>
      </Paper>
    </Container>
  );
}
export default memo(LoginView);
