export const EXAMPLES = [
  {
    name: "Merge sort",
    code: `def merge(left, right):
    merged = []
    i = j = 0
    while i < len(left) and j < len(right):
        if left[i] <= right[j]:
            merged.append(left[i])
            i += 1
        else:
            merged.append(right[j])
            j += 1
    merged += left[i:] + right[j:]
    return merged

def merge_sort(arr):
    if len(arr) <= 1:
        return arr
    mid = len(arr) // 2
    left = merge_sort(arr[:mid])
    right = merge_sort(arr[mid:])
    return merge(left, right)

nums = [5, 3, 8, 6, 7, 2]
print(merge_sort(nums))`,
  },
  {
    name: "Bubble sort",
    code: `nums = [5, 3, 8, 6, 7, 2]
for i in range(len(nums) - 1, 0, -1):
    for j in range(i):
        if nums[j] > nums[j + 1]:
            nums[j], nums[j + 1] = nums[j + 1], nums[j]
print(nums)`,
  },
  {
    name: "Binary search",
    code: `nums = [2, 3, 5, 6, 7, 8]
target = 7
left, right = 0, len(nums) - 1
while left <= right:
    mid = (left + right) // 2
    if nums[mid] == target:
        print("Found at index", mid)
        break
    if nums[mid] < target:
        left = mid + 1
    else:
        right = mid - 1`,
  },
  {
    name: "Factorial",
    code: `def factorial(n):
    if n <= 1:
        return 1
    return n * factorial(n - 1)

print(factorial(5))`,
  },
  {
    name: "Dictionary frequency",
    code: `nums = [1, 1, 1, 2, 2, 3]
freq = {}
for num in nums:
    freq[num] = freq.get(num, 0) + 1
print(freq)`,
  },
  {
    name: "Blank template",
    code: "# Write your Python code here\nprint(\"Hello, Python!\")",
  },
];
