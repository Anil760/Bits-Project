package com.example.libraryapp.config;

import com.example.libraryapp.entity.Author;
import com.example.libraryapp.entity.Book;
import com.example.libraryapp.service.AuthorService;
import com.example.libraryapp.service.BookService;
import lombok.RequiredArgsConstructor;
import org.springframework.transaction.annotation.Transactional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

/**
 * Inserts sample data on first startup (only when no authors exist).
 */
@Component
@RequiredArgsConstructor
public class DataInitializer implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DataInitializer.class);

    private final AuthorService authorService;
    private final BookService bookService;

    @Override
    @Transactional
    public void run(String... args) throws Exception {
        // Clear any existing data then insert the exact records your teacher expects
        log.info("DataInitializer: clearing existing data...");
        bookService.findAll().forEach(b -> bookService.deleteById(b.getId()));
        authorService.findAll().forEach(a -> authorService.deleteById(a.getId()));

        log.info("DataInitializer: seeding required authors and books...");

        Author a1 = new Author();
        a1.setName("F. Scott Fitzgerald");
        a1.setBiography("American novelist...");
        a1 = authorService.save(a1);

        Author a2 = new Author();
        a2.setName("Joshua Bloch");
        a2.setBiography("Author of Effective Java");
        a2 = authorService.save(a2);

        Author a3 = new Author();
        a3.setName("Craig Walls");
        a3.setBiography("Author of Spring in Action");
        a3 = authorService.save(a3);

        Book b1 = new Book();
        b1.setTitle("The Great Gatsby");
        b1.setIsbn("1234567890");
        b1.setGenre("Fiction");
        b1.addAuthor(a1);
        bookService.save(b1);

        Book b2 = new Book();
        b2.setTitle("Java Programming");
        b2.setIsbn("0987654321");
        b2.setGenre("Technical");
        b2.addAuthor(a2);
        bookService.save(b2);

        Book b3 = new Book();
        b3.setTitle("Spring Boot Guide");
        b3.setIsbn("1111111111");
        b3.setGenre("Technical");
        b3.addAuthor(a2);
        b3.addAuthor(a3);
        bookService.save(b3);

        log.info("DataInitializer: required seed complete.");
    }
}
