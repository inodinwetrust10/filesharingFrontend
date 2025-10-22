import { useState, useEffect } from 'react';
import { MantineProvider } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import LoginView from './components/LoginView';
import MainView from './components/MainView';
import { connect } from './hooks/useWebsocket';
import '@mantine/core/styles.css';

function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  useEffect(() => {
    connect('ws://localhost:8080/');
  }, []);

  return (
    <MantineProvider defaultColorScheme="dark">
      <Notifications />
      {isLoggedIn ? (
        <MainView />
      ) : (
        <LoginView
          onLoginSuccess={() => setIsLoggedIn(true)}
        />
      )}
    </MantineProvider>
  );
}

export default App;
