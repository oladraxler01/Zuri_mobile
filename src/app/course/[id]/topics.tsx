import React, { useState } from 'react';
import { WeakTopicsFromZuri } from '@/components/academic/from-zuri';
import { MasteryMap } from '@/components/academic/mastery-map';
import { withCourse } from '@/components/course/with-course';
import { Layer, TextLink } from '@/components/layers';
import { practiseTopic, TopicRows } from '@/components/study/topic-rows';
import { useMastery } from '@/hooks/use-mastery';
import { Button, Text } from '@/theme';

export default withCourse(function CourseTopicsScreen({ course }) {
  const topics = useMastery(course.id);
  const [syllabus, setSyllabus] = useState(false);
  const work = topics.find((t) => t.level === 'weak') ?? topics.find((t) => t.level === 'developing') ?? topics.find((t) => t.level === 'new');
  return (
    <Layer
        leave="back"
        leaveTo={`/course/${course.id}`}
        label={course.code}
        title="What I know"
        footer={work ? <Button label={work.level === 'weak' ? 'Practise the weak one' : `Practise ${work.concept}`} onPress={() => practiseTopic(work)} block /> : null}
      >
        {topics.length ? <TopicRows topics={topics} /> : <Text color="text-muted">Topics come from your recorded classes and uploaded notes.</Text>}
        <WeakTopicsFromZuri course={course} />
        {course.catalogue && !syllabus && <TextLink label="The whole syllabus" onPress={() => setSyllabus(true)} />}
        {syllabus && <MasteryMap course={course} />}
      </Layer>
  );
});
