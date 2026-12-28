import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Layer, leaveLayer, Statement } from '@/components/layers';
import { useAcademic, type CourseItem } from '@/context/academic-context';
import { useOpened } from '@/services/home-memory';
import { Button } from '@/theme';

/** The course a layer is about, from its address, or a plain "it's gone" screen. */
export function withCourse(Screen: React.ComponentType<{ course: CourseItem }>) {
  return function CourseLayer() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const { state, hydrated } = useAcademic();
    const course = state.courses.find((c) => c.id === id);
    useOpened('course', course?.id);
    if (course) return <Screen course={course} />;
    const back = () => leaveLayer('/(tabs)/explore');
    return (
      <Layer focus leave="back" onLeave={back} footer={hydrated ? <Button label="Go back" onPress={back} block /> : null}>
        {hydrated && <Statement>This course isn’t in your list any more</Statement>}
      </Layer>
    );
  };
}
