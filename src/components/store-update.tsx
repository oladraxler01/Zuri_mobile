import React from 'react';
import { Layer, Statement } from '@/components/layers';
import { openStore, updateLater, useStorePrompt } from '@/services/store-update';
import { BottomSheet, Button, Text } from '@/theme';

/** The pop-up for a newer version in the store. Mounted once, in the root layout. */
export function StoreUpdateSheet() {
  const prompt = useStorePrompt();
  const update = () => {
    updateLater(); // don't ask again the moment they come back from the store
    openStore();
  };
  return (
    <BottomSheet
      visible={prompt === 'offer'}
      onDismiss={updateLater}
      title="A new version of Zuri is ready"
      primary={{ label: 'Update', onPress: update }}
      secondary={{ label: 'Later', onPress: updateLater }}
    >
      <Text color="text-muted">It takes a minute. Nothing is lost.</Text>
    </BottomSheet>
  );
}

/** Shown in place of every screen when this version is too old to use. */
export function UpdateRequiredScreen() {
  return (
    <Layer focus footer={<Button label="Update" onPress={openStore} block />}>
      <Statement>Time for an update</Statement>
      <Text color="text-muted">This version of Zuri has stopped working. Updating takes a minute. Nothing is lost.</Text>
    </Layer>
  );
}
